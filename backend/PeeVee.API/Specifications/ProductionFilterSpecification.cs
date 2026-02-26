using PeeVee.API.Models.Domain;
using PeeVee.API.Repositories.Specifications;

namespace PeeVee.API.Specifications
{
    public class ProductionFilterSpecification : BaseSpecification<DailyProduction>
    {
        // Single-date filter: uses a >= / < range so EF Core translates it correctly to SQL.
        // Using .Date == .Date equality can fail to translate on some EF Core / SQL Server versions.
        public ProductionFilterSpecification(DateOnly? date, string? shift)
            : base(p =>
                (!date.HasValue || p.ProductionDate == date.Value) &&
                (string.IsNullOrEmpty(shift) || p.ShiftName == shift)
            )
        {
        }

        public ProductionFilterSpecification(DateOnly? startDate, DateOnly? endDate, string? shift)
            : base(p =>
                (!startDate.HasValue || p.ProductionDate >= startDate.Value) &&
                (!endDate.HasValue || p.ProductionDate <= endDate.Value) &&
                (string.IsNullOrEmpty(shift) || p.ShiftName == shift)
            )
        {
        }
    }
}
