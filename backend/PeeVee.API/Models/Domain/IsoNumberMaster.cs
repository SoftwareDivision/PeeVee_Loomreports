using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class IsoNumberMaster
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public required string IsoNumber { get; set; }
    }
}
