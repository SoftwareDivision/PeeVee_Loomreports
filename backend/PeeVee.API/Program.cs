using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Repositories;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Server.Kestrel.Core;
// Enable Npgsql legacy timestamp behavior to handle both 'timestamp' and 'timestamptz' columns
// seamlessly across all PostgreSQL databases (dev, client production, and published environments)
AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

var builder = WebApplication.CreateBuilder(args);

builder.Logging.ClearProviders();
builder.Logging.AddConsole();
builder.Logging.AddDebug();

static bool IsAllowedOrigin(string? origin, string[]? extraOrigins = null)
{
    // Fully permissive: Allow any origin that is not null or whitespace
    return !string.IsNullOrWhiteSpace(origin);
}

var configuredUrls = builder.Configuration["Urls"];
if (!string.IsNullOrWhiteSpace(configuredUrls))
{
    builder.WebHost.UseUrls(configuredUrls);
}

// Add services to the container.
builder.Services.AddControllers();
builder.Services.AddMemoryCache();
builder.Services.AddHttpClient(); // Register HttpClient for external API calls

// Register Repositories
builder.Services.AddScoped(typeof(IRepository<>), typeof(Repository<>));
builder.Services.AddScoped<PeeVee.API.Services.IFormulaService, PeeVee.API.Services.FormulaService>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<PeeVee.API.Services.IAuditService, PeeVee.API.Services.AuditService>();

// Register HttpClient with SSL certificate bypass (for development)
builder.Services.AddHttpClient("ExternalApi", (sp, client) =>
{
    var baseUrl = builder.Configuration["ExternalApi:ReportBaseUrl"] ?? "http://localhost:7089";
    // Ensure the base URL ends with a slash for proper relative path combining
    if (!baseUrl.EndsWith("/")) baseUrl += "/";
    client.BaseAddress = new Uri(baseUrl);
})
.ConfigurePrimaryHttpMessageHandler(() =>
{
    return new HttpClientHandler
    {
        ServerCertificateCustomValidationCallback = HttpClientHandler.DangerousAcceptAnyServerCertificateValidator,
        SslProtocols = System.Security.Authentication.SslProtocols.Tls12 | System.Security.Authentication.SslProtocols.Tls13
    };
});

// Add Authentication
builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = Microsoft.AspNetCore.Authentication.JwtBearer.JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = Microsoft.AspNetCore.Authentication.JwtBearer.JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new Microsoft.IdentityModel.Tokens.TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = builder.Configuration["Jwt:Issuer"],
        ValidAudience = builder.Configuration["Jwt:Audience"],
        IssuerSigningKey = new Microsoft.IdentityModel.Tokens.SymmetricSecurityKey(
            System.Text.Encoding.UTF8.GetBytes(builder.Configuration["Jwt:Key"] ?? string.Empty))
    };
});

// Configure File Upload Limits (effectively removing size limits)
builder.Services.Configure<FormOptions>(x =>
{
    x.ValueLengthLimit = int.MaxValue;
    x.MultipartBodyLengthLimit = long.MaxValue;
    x.MultipartHeadersLengthLimit = int.MaxValue;
});

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = long.MaxValue;
});

// Add Database Context
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection"),
        sqlOptions => sqlOptions.UseCompatibilityLevel(120)));

// Add PPC PostgreSQL Database Context (read-only proxy)
builder.Services.AddDbContext<PeeVee.API.Data.PpcDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("PpcConnection")));

// Register PostgreSQL background live sync service
builder.Services.AddSingleton<PeeVee.API.Services.PostgresLiveSyncService>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<PeeVee.API.Services.PostgresLiveSyncService>());
builder.Services.AddSingleton<PeeVee.API.Services.IPostgresLiveSyncService>(sp => sp.GetRequiredService<PeeVee.API.Services.PostgresLiveSyncService>());

// Add CORS for local frontend development and configured origins.
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowLocalDev",
        policy =>
        {
            policy.SetIsOriginAllowed(origin => IsAllowedOrigin(origin, allowedOrigins))
                .AllowAnyMethod()
                .AllowAnyHeader()
                .AllowCredentials();
        });
});

// Learn more about configuring Swagger/OpenAPI at https://aka.ms/aspnetcore/swashbuckle
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

// Ensure both preflight and normal responses carry CORS headers.
app.Use(async (context, next) =>
{
    var origin = context.Request.Headers.Origin.ToString();
    if (!string.IsNullOrWhiteSpace(origin))
    {
        context.Response.Headers.AccessControlAllowOrigin = origin;
        context.Response.Headers.AccessControlAllowCredentials = "true";
        context.Response.Headers.AccessControlAllowHeaders = "Content-Type, Authorization, X-Requested-With, X-CSRF-Token, Accept";
        context.Response.Headers.AccessControlAllowMethods = "GET, POST, PUT, DELETE, OPTIONS, PATCH";
        context.Response.Headers.Vary = "Origin";

        if (context.Request.Method == "OPTIONS")
        {
            context.Response.Headers.AccessControlMaxAge = "3600";
            context.Response.StatusCode = 204; // No Content
            return;
        }

        context.Response.OnStarting(() =>
        {
            context.Response.Headers.AccessControlAllowOrigin = origin;
            context.Response.Headers.AccessControlAllowCredentials = "true";
            context.Response.Headers.AccessControlAllowHeaders = "Content-Type, Authorization, X-Requested-With, X-CSRF-Token, Accept";
            context.Response.Headers.AccessControlAllowMethods = "GET, POST, PUT, DELETE, OPTIONS, PATCH";
            return Task.CompletedTask;
        });
    }

    await next();
});

// Always enable Swagger (including Production)
app.UseSwagger();
app.UseSwaggerUI();

// app.UseHttpsRedirection();

app.UseCors("AllowLocalDev");

app.UseAuthentication();
app.UseAuthorization();

app.UseMiddleware<PeeVee.API.Middleware.PermissionMiddleware>();

app.MapControllers();

// Add a landing page map
app.MapGet("/", () => Results.Content(
    @"<html>
        <head><title>PeeVee API</title></head>
        <body style='font-family: Arial, sans-serif; text-align: center; margin-top: 50px;'>
            <h1 style='color: #4CAF50;'>PeeVee API is running successfully!</h1>
            <p><a href='/swagger' style='color: #008CBA; text-decoration: none; font-size: 18px;'>Go to Swagger UI</a></p>
        </body>
      </html>", "text/html"));

// Seed Database
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<AppDbContext>();

        // 1. Automatically apply any pending EF Core migrations on startup (ensures DB & base tables exist first)
        try {
            Console.WriteLine("[Database] Checking and applying pending migrations automatically...");
            await context.Database.MigrateAsync();
            Console.WriteLine("[Database] Migrations applied successfully.");
        } catch (Exception migEx) {
            Console.WriteLine("[Database Migration Warning] " + migEx.Message);
        }

        // 2. Manual fix for GroupId nullability and missing columns (e.g. TotalCmpx, WarpCmpx, WeftCmpx)
        try {
            await context.Database.ExecuteSqlRawAsync("IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[MajorDetentionEntries]') AND name = N'GroupId') ALTER TABLE [MajorDetentionEntries] ALTER COLUMN [GroupId] INT NULL;");
            
            // Fix for missing columns in DailyProduction
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'Efficiency') ALTER TABLE [DailyProduction] ADD [Efficiency] DECIMAL(18, 2) NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'EPI') ALTER TABLE [DailyProduction] ADD [EPI] DECIMAL(18, 2) NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'PPI') ALTER TABLE [DailyProduction] ADD [PPI] DECIMAL(18, 2) NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'WarpCmpx') ALTER TABLE [DailyProduction] ADD [WarpCmpx] DECIMAL(18, 2) NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'WeftCmpx') ALTER TABLE [DailyProduction] ADD [WeftCmpx] DECIMAL(18, 2) NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'TotalCmpx') ALTER TABLE [DailyProduction] ADD [TotalCmpx] DECIMAL(18, 2) NULL;");
            
            // Safe copy of existing CMPF data to CMPX before dropping old columns
            try {
                await context.Database.ExecuteSqlRawAsync("IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'WarpCmpf') AND EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'WarpCmpx') EXEC('UPDATE [DailyProduction] SET [WarpCmpx] = [WarpCmpf] WHERE [WarpCmpx] IS NULL AND [WarpCmpf] IS NOT NULL');");
                await context.Database.ExecuteSqlRawAsync("IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'WeftCmpf') AND EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'WeftCmpx') EXEC('UPDATE [DailyProduction] SET [WeftCmpx] = [WeftCmpf] WHERE [WeftCmpx] IS NULL AND [WeftCmpf] IS NOT NULL');");
                await context.Database.ExecuteSqlRawAsync("IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'TotalCmpf') AND EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'TotalCmpx') EXEC('UPDATE [DailyProduction] SET [TotalCmpx] = [TotalCmpf] WHERE [TotalCmpx] IS NULL AND [TotalCmpf] IS NOT NULL');");
            } catch (Exception) {
                // Ignore copy errors
            }

            // Drop old CMPF columns from the database
            try {
                await context.Database.ExecuteSqlRawAsync("IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'WarpCmpf') ALTER TABLE [DailyProduction] DROP COLUMN [WarpCmpf];");
                await context.Database.ExecuteSqlRawAsync("IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'WeftCmpf') ALTER TABLE [DailyProduction] DROP COLUMN [WeftCmpf];");
                await context.Database.ExecuteSqlRawAsync("IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DailyProduction]') AND name = N'TotalCmpf') ALTER TABLE [DailyProduction] DROP COLUMN [TotalCmpf];");
            } catch (Exception) {
                // Ignore drop errors
            }
            
            // Fix for missing columns in DetentionData
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DetentionData]') AND name = N'Shift') ALTER TABLE [DetentionData] ADD [Shift] NVARCHAR(MAX) DEFAULT '' NOT NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DetentionData]') AND name = N'ReedChange') ALTER TABLE [DetentionData] ADD [ReedChange] DECIMAL(18, 2) NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DetentionData]') AND name = N'Maintenance') ALTER TABLE [DetentionData] ADD [Maintenance] DECIMAL(18, 2) NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DetentionData]') AND name = N'BeamKnotting') ALTER TABLE [DetentionData] ADD [BeamKnotting] DECIMAL(18, 2) NULL;");
            await context.Database.ExecuteSqlRawAsync("IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID(N'[DetentionData]') AND name = N'BeamGaitting') ALTER TABLE [DetentionData] ADD [BeamGaitting] DECIMAL(18, 2) NULL;");

            // Manual creation of SortAssignmentSnapshots table
            await context.Database.ExecuteSqlRawAsync(@"
                IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[SortAssignmentSnapshots]') AND type in (N'U'))
                BEGIN
                    CREATE TABLE [SortAssignmentSnapshots] (
                        [Id] int NOT NULL IDENTITY,
                        [ProductionDate] date NOT NULL,
                        [ShiftName] nvarchar(450) NOT NULL,
                        [LoomNo] nvarchar(450) NOT NULL,
                        [SortNo] nvarchar(max) NULL,
                        [WarpCount1] nvarchar(max) NULL,
                        [WarpYarnType1] nvarchar(max) NULL,
                        [WarpMaterial1] nvarchar(max) NULL,
                        [WarpBlendPer1] nvarchar(max) NULL,
                        [WarpCount2] nvarchar(max) NULL,
                        [WarpYarnType2] nvarchar(max) NULL,
                        [WarpMaterial2] nvarchar(max) NULL,
                        [WarpBlendPer2] nvarchar(max) NULL,
                        [WeftCount1] nvarchar(max) NULL,
                        [WeftYarnType1] nvarchar(max) NULL,
                        [WeftMaterial1] nvarchar(max) NULL,
                        [WeftBlendPer1] nvarchar(max) NULL,
                        [WeftCount2] nvarchar(max) NULL,
                        [WeftYarnType2] nvarchar(max) NULL,
                        [WeftMaterial2] nvarchar(max) NULL,
                        [WeftBlendPer2] nvarchar(max) NULL,
                        [WeftCount3] nvarchar(max) NULL,
                        [WeftYarnType3] nvarchar(max) NULL,
                        [WeftMaterial3] nvarchar(max) NULL,
                        [WeftBlendPer3] nvarchar(max) NULL,
                        [EndsInch1] decimal(18,2) NULL,
                        [EndsInch2] decimal(18,2) NULL,
                        [ReedCount] nvarchar(max) NULL,
                        [NoOfEndsDent] nvarchar(max) NULL,
                        [PicksInch1] decimal(18,2) NULL,
                        [PicksInch2] decimal(18,2) NULL,
                        [PicksInch3] decimal(18,2) NULL,
                        [ReedSpace] nvarchar(max) NULL,
                        [Weave] nvarchar(max) NULL,
                        [Direction] nvarchar(max) NULL,
                        [UnsizedGlm] decimal(18,2) NULL,
                        [UnsizedGsm] decimal(18,2) NULL,
                        [HsnCode] nvarchar(max) NULL,
                        [Remarks] nvarchar(max) NULL,
                        [CreatedAt] datetime2 NOT NULL,
                        CONSTRAINT [PK_SortAssignmentSnapshots] PRIMARY KEY ([Id])
                    );
                END
            ");

            await context.Database.ExecuteSqlRawAsync(@"
                IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[SortAssignmentSnapshots]') AND type in (N'U'))
                   AND NOT EXISTS (SELECT * FROM sys.indexes WHERE name = N'IX_SortAssignmentSnapshots_ProductionDate_LoomNo_ShiftName' AND object_id = OBJECT_ID(N'[SortAssignmentSnapshots]'))
                BEGIN
                    CREATE UNIQUE INDEX [IX_SortAssignmentSnapshots_ProductionDate_LoomNo_ShiftName] ON [SortAssignmentSnapshots] ([ProductionDate], [LoomNo], [ShiftName]);
                END
            ");

            // Manual creation of IsoNumberMasters table
            await context.Database.ExecuteSqlRawAsync(@"
                IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[IsoNumberMasters]') AND type in (N'U'))
                BEGIN
                    CREATE TABLE [IsoNumberMasters] (
                        [Id] int NOT NULL IDENTITY,
                        [IsoNumber] nvarchar(max) NOT NULL,
                        CONSTRAINT [PK_IsoNumberMasters] PRIMARY KEY ([Id])
                    );
                END
            ");

            // Manual creation of HardWasteEntries table
            await context.Database.ExecuteSqlRawAsync(@"
                IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[HardWasteEntries]') AND type in (N'U'))
                BEGIN
                    CREATE TABLE [HardWasteEntries] (
                        [Id] int NOT NULL IDENTITY,
                        [Date] datetime2 NOT NULL,
                        [Category] nvarchar(50) NOT NULL,
                        [UnitName] nvarchar(50) NOT NULL,
                        [Weight] decimal(18,2) NOT NULL,
                        CONSTRAINT [PK_HardWasteEntries] PRIMARY KEY ([Id])
                    );
                    CREATE INDEX [IX_HardWasteEntries_Date] ON [HardWasteEntries] ([Date]);
                    CREATE UNIQUE INDEX [IX_HardWasteEntries_Date_UnitName] ON [HardWasteEntries] ([Date], [UnitName]);
                END
            ");
        } catch (Exception ex) { 
            Console.WriteLine("Manual schema fix warning: " + ex.Message);
        }

        // 3. Automated self-healing schema initialization & seed data
        await DbInitializer.Initialize(context);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"Database initialization warning: {ex.Message}");
    }
}

app.Run();
