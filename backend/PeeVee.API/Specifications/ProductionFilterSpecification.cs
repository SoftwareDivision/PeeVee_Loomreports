using PeeVee.API.Models.Domain;
using PeeVee.API.Repositories.Specifications;

namespace PeeVee.API.Specifications
{
    public class ProductionFilterSpecification : BaseSpecification<DailyProduction>
    {
        public ProductionFilterSpecification(DateTime? date, string? shift)
            : base(p =>
                (!date.HasValue || p.ProductionDate.Date == date.Value.Date) &&
                (string.IsNullOrEmpty(shift) || p.ShiftName == shift)
            )
        {
        }

        public ProductionFilterSpecification(DateTime? startDate, DateTime? endDate, string? shift)
            : base(p =>
                (!startDate.HasValue || p.ProductionDate.Date >= startDate.Value.Date) &&
                (!endDate.HasValue || p.ProductionDate.Date <= endDate.Value.Date) &&
                (string.IsNullOrEmpty(shift) || p.ShiftName == shift)
            )
        {
        }
    }
}
