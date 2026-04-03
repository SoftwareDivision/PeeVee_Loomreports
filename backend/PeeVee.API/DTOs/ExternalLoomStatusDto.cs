using System.Text.Json.Serialization;

namespace PeeVee.API.DTOs
{
    /// <summary>
    /// DTO to match external LoomStatus API response format
    /// External API: http://localhost:7089/api/Report/GetLoomStatusReport
    /// Note: Returns a plain array, not wrapped in an object
    /// </summary>
    public class ExternalLoomStatusDto
    {
        [JsonPropertyName("sortNo")]
        public string SortNo { get; set; } = string.Empty;
        
        [JsonPropertyName("quality")]
        public string? Quality { get; set; }
        
        [JsonPropertyName("allLooms")]
        public List<string> AllLooms { get; set; } = new();  // Array of strings, not comma-separated
        
        [JsonPropertyName("total")]
        public int Total { get; set; }
    }
}
