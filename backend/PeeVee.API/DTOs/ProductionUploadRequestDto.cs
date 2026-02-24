using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.DTOs
{
    public class ProductionUploadRequestDto
    {
        [Required]
        public string FileName { get; set; } = string.Empty;

        [Required]
        public List<DailyProduction> Productions { get; set; } = new();
    }
}
