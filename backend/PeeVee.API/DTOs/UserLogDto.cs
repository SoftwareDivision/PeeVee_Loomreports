namespace PeeVee.API.DTOs
{
    public class UserLogDto
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public required string UserName { get; set; }
        public required string Action { get; set; }
        public required string Details { get; set; }
        public required string IpAddress { get; set; }
        public DateTime Timestamp { get; set; }
    }

    public class UserLogPagedResult
    {
        public List<UserLogDto> Items { get; set; } = new List<UserLogDto>();
        public int TotalCount { get; set; }
        public int Page { get; set; }
        public int PageSize { get; set; }
        public int TotalPages { get; set; }
    }

    public class CreateUserLogDto
    {
        public required string Action { get; set; }
        public required string Details { get; set; }
    }
}
