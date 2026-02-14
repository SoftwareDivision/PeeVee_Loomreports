using PeeVee.API.Models.Domain;
using PeeVee.API.Repositories.Specifications;
using System;

namespace PeeVee.API.Specifications
{
    public class MachineProductionFilterSpecification : BaseSpecification<MachineProductionData>
    {
        public MachineProductionFilterSpecification(DateTime? date, DateTime? startDate = null, DateTime? endDate = null)
            : base(x =>
                (!date.HasValue || x.Date.Date == date.Value.Date) &&
                (!startDate.HasValue || x.Date.Date >= startDate.Value.Date) &&
                (!endDate.HasValue || x.Date.Date <= endDate.Value.Date)
            )
        {
            AddOrderBy(x => x.MachineName);
        }
    }
}
