using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.DTOs;
using PeeVee.API.Models.Domain;
using System.Security.Claims;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = "Administrator")]
    public class UserLogsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public UserLogsController(AppDbContext context)
        {
            _context = context;
        }

        /// <summary>
        /// Get paginated, filterable user logs.
        /// </summary>
        [HttpGet]
        public async Task<ActionResult<UserLogPagedResult>> GetUserLogs(
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 50,
            [FromQuery] int? userId = null,
            [FromQuery] string? action = null,
            [FromQuery] DateTime? from = null,
            [FromQuery] DateTime? to = null)
        {
            var query = _context.UserLogs
                .Include(ul => ul.User)
                .AsQueryable();

            // Apply filters
            if (userId.HasValue)
                query = query.Where(ul => ul.UserId == userId.Value);

            if (!string.IsNullOrEmpty(action))
                query = query.Where(ul => ul.Action == action);

            if (from.HasValue)
                query = query.Where(ul => ul.Timestamp >= from.Value);

            if (to.HasValue)
                query = query.Where(ul => ul.Timestamp <= to.Value.Date.AddDays(1));

            var totalCount = await query.CountAsync();

            var items = await query
                .OrderByDescending(ul => ul.Timestamp)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(ul => new UserLogDto
                {
                    Id = ul.Id,
                    UserId = ul.UserId,
                    UserName = ul.User != null ? ul.User.Name : "Unknown",
                    Action = ul.Action,
                    Details = ul.Details,
                    IpAddress = ul.IpAddress,
                    Timestamp = ul.Timestamp
                })
                .ToListAsync();

            return Ok(new UserLogPagedResult
            {
                Items = items,
                TotalCount = totalCount,
                Page = page,
                PageSize = pageSize,
                TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
            });
        }

        /// <summary>
        /// Get distinct action types for filter dropdown.
        /// </summary>
        [HttpGet("actions")]
        public async Task<ActionResult<List<string>>> GetActions()
        {
            var actions = await _context.UserLogs
                .Select(ul => ul.Action)
                .Distinct()
                .OrderBy(a => a)
                .ToListAsync();

            return Ok(actions);
        }

        /// <summary>
        /// Manually create a log entry (for frontend-triggered events).
        /// </summary>
        [HttpPost]
        [Authorize] // Any authenticated user can log their own actions
        public async Task<IActionResult> CreateLog([FromBody] CreateUserLogDto dto)
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (string.IsNullOrEmpty(userIdClaim) || !int.TryParse(userIdClaim, out var userId))
                return Unauthorized();

            // Verify user still exists in DB (handle stale tokens/DB resets)
            if (!await _context.Users.AnyAsync(u => u.Id == userId))
                return Unauthorized("User account no longer exists in database. Please log in again.");

            var log = new UserLog
            {
                UserId = userId,
                Action = dto.Action,
                Details = dto.Details,
                IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "Unknown",
                Timestamp = DateTime.UtcNow
            };

            _context.UserLogs.Add(log);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Log entry created" });
        }
    }
}
