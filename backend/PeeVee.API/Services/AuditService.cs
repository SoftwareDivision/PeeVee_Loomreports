using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using System.Security.Claims;

namespace PeeVee.API.Services
{
    public interface IAuditService
    {
        Task LogAsync(string action, string details);
    }

    public class AuditService : IAuditService
    {
        private readonly AppDbContext _context;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public AuditService(AppDbContext context, IHttpContextAccessor httpContextAccessor)
        {
            _context = context;
            _httpContextAccessor = httpContextAccessor;
        }

        public async Task LogAsync(string action, string details)
        {
            var httpContext = _httpContextAccessor.HttpContext;
            if (httpContext == null) return;

            var userIdClaim = httpContext.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                           ?? httpContext.User.FindFirst("nameid")?.Value;

            if (!int.TryParse(userIdClaim, out var userId))
                return; // Anonymous or unparseable — skip

            _context.UserLogs.Add(new UserLog
            {
                UserId = userId,
                Action = action,
                Details = details,
                IpAddress = httpContext.Connection.RemoteIpAddress?.ToString() ?? "Unknown",
                Timestamp = DateTime.UtcNow
            });

            await _context.SaveChangesAsync();
        }
    }
}
