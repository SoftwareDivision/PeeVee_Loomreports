using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class RolePermissions
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public int RoleId { get; set; }

        [Required]
        public int AppPageId { get; set; }

        public bool CanView { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }

        [ForeignKey("RoleId")]
        public virtual Roles Role { get; set; } = null!;

        [ForeignKey("AppPageId")]
        public virtual AppPages AppPage { get; set; } = null!;
    }
}
