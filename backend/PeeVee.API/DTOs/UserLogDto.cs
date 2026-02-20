namespace PeeVee.API.DTOs
{
    public class UserLogDto
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public string UserName { get; set; }
        public string Action { get; set; }
        public string Details { get; set; }
        public string IpAddress { get; set; }
        public DateTime Timestamp { get; set; }
    }

    public class UserLogPagedResult
    {
        public List<UserLogDto> Items { get; set; }
        public int TotalCount { get; set; }
        public int Page { get; set; }
        public int PageSize { get; set; }
        public int TotalPages { get; set; }
    }

    public class CreateUserLogDto
    {
        public string Action { get; set; }
        public string Details { get; set; }
    }
}
