using System;

namespace PeeVee.API.Attributes
{
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
    public class PagePermissionAttribute : Attribute
    {
        public string PageName { get; }
        public PagePermissionAttribute(string pageName)
        {
            PageName = pageName;
        }
    }
}
