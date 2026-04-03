
using System;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

class Program {
    static async Task Main() {
        var client = new HttpClient();
        
        // 1. Login
        var loginContent = new StringContent(JsonSerializer.Serialize(new { email = "admin@admin.com", password = "AdminPassword123!" }), Encoding.UTF8, "application/json");
        var loginRes = await client.PostAsync("http://localhost:8080/api/Auth/login", loginContent);
        if (!loginRes.IsSuccessStatusCode) {
            Console.WriteLine("Login failed: " + await loginRes.Content.ReadAsStringAsync());
            return;
        }
        var loginData = JsonDocument.Parse(await loginRes.Content.ReadAsStringAsync());
        var token = loginData.RootElement.GetProperty("token").GetString();
        
        // 2. Post Data
        client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token);
        var kgContent = new StringContent(JsonSerializer.Serialize(new {
            date = "2026-02-23T00:00:00Z",
            shift = "A",
            loomNo = "1",
            category = "Knotting & Gaitting",
            timeHours = 4.5,
            remarks = "Test"
        }), Encoding.UTF8, "application/json");
        
        var res = await client.PostAsync("http://localhost:8080/api/Reports/knotting-gaitting", kgContent);
        Console.WriteLine("Status: " + res.StatusCode);
        Console.WriteLine("Body: " + await res.Content.ReadAsStringAsync());
    }
}
Main().Wait();

