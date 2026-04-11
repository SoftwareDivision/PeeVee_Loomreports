using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Attributes;
using PeeVee.API.Data;
using System.Security.Claims;

namespace PeeVee.API.Middleware
{
    public class PermissionMiddleware
    {
        private readonly RequestDelegate _next;

        public PermissionMiddleware(RequestDelegate next)
        {
            _next = next;
        }

        public async Task InvokeAsync(HttpContext context, AppDbContext dbContext)
        {
            var endpoint = context.GetEndpoint();
            if (endpoint == null)
            {
                await _next(context);
                return;
            }

            var attribute = endpoint.Metadata.GetMetadata<PagePermissionAttribute>();
            if (attribute == null)
            {
                await _next(context);
                return;
            }

            if (!context.User.Identity?.IsAuthenticated ?? true)
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return;
            }

            var userIdClaim = context.User.Claims.FirstOrDefault(c => c.Type == ClaimTypes.NameIdentifier)?.Value;
            if (string.IsNullOrEmpty(userIdClaim) || !int.TryParse(userIdClaim, out int userId))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return;
            }

            var user = await dbContext.Users.FindAsync(userId);
            if (user == null)
            {
                 context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                 await context.Response.WriteAsync($"Auth Error: User ID {userId} not found in DB. Your session may be stale. Please log in again.");
                 return;
            }

            if (user.RoleId == null)
            {
                 context.Response.StatusCode = StatusCodes.Status403Forbidden;
                 await context.Response.WriteAsync($"Permission Error: User ID {userId} has no assigned Role.");
                 return;
            }

            var page = await dbContext.AppPages.FirstOrDefaultAsync(p => p.Name == attribute.PageName);
            if (page == null)
            {
                 context.Response.StatusCode = StatusCodes.Status403Forbidden;
                 await context.Response.WriteAsync($"Permission Error: Page '{attribute.PageName}' not found in AppPages table.");
                 return;
            }

            var permission = await dbContext.RolePermissions
                .FirstOrDefaultAsync(p => p.RoleId == user.RoleId && p.AppPageId == page.Id);

            if (permission == null)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsync($"Permission Error: No entry found for Role ID {user.RoleId} on Page '{attribute.PageName}'.");
                return;
            }

            var method = context.Request.Method.ToUpper();
            bool isAllowed = false;

            if (method == "GET") isAllowed = permission.CanView;
            // Treat POST as "Create" -> CanEdit? (Simpler model: Edit covers Create/Update)
            else if (method == "POST" || method == "PUT" || method == "PATCH") isAllowed = permission.CanEdit;
            else if (method == "DELETE") isAllowed = permission.CanDelete;

            if (!isAllowed)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsync($"Access Denied: Method {method} requires {(method == "GET" ? "CanView" : "CanEdit")} permission.");
                return;
            }

            await _next(context);
        }
    }
}
