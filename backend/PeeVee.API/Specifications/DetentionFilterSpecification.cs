using PeeVee.API.Models.Domain;
using PeeVee.API.Repositories.Specifications;
using System;

namespace PeeVee.API.Specifications
{
    public class DetentionFilterSpecification : BaseSpecification<DetentionData>
    {
        public DetentionFilterSpecification(DateOnly? date, string? shift = null, DateOnly? startDate = null, DateOnly? endDate = null)
            : base(x =>
                (!date.HasValue || x.Date == date.Value) &&
                (!startDate.HasValue || x.Date >= startDate.Value) &&
                (!endDate.HasValue || x.Date <= endDate.Value) &&
                (string.IsNullOrEmpty(shift) || x.Shift == shift)
            )
        {
            AddOrderBy(x => x.LoomNo);
        }
    }
}
