using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class AppPages
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public string Name { get; set; }

        [Required]
        public string Route { get; set; }
    }
}
