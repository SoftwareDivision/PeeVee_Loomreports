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
            if (user == null || user.RoleId == null)
            {
                 context.Response.StatusCode = StatusCodes.Status403Forbidden;
                 return;
            }

            var page = await dbContext.AppPages.FirstOrDefaultAsync(p => p.Name == attribute.PageName);
            if (page == null)
            {
                 context.Response.StatusCode = StatusCodes.Status403Forbidden;
                 await context.Response.WriteAsync($"Permission configuration error: Page '{attribute.PageName}' not found.");
                 return;
            }

            var permission = await dbContext.RolePermissions
                .FirstOrDefaultAsync(p => p.RoleId == user.RoleId && p.AppPageId == page.Id);

            if (permission == null)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            var method = context.Request.Method.ToUpper();
            bool isAllowed = false;

            if (method == "GET") isAllowed = permission.CanView;
            // Treat POST as "Create" -> CanEdit? (Simpler model: Edit covers Create/Update)
            // Tech Spec says: Create, Edit, Delete. 
            // My RolePermissions model has: CanView, CanEdit, CanDelete.
            // So default to: POST/PUT/PATCH -> CanEdit. DELETE -> CanDelete.
            else if (method == "POST" || method == "PUT" || method == "PATCH") isAllowed = permission.CanEdit;
            else if (method == "DELETE") isAllowed = permission.CanDelete;

            if (!isAllowed)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            await _next(context);
        }
    }
}
