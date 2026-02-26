using PeeVee.API.Models.Domain;
using PeeVee.API.Repositories.Specifications;
using System;

namespace PeeVee.API.Specifications
{
    public class MachineProductionFilterSpecification : BaseSpecification<MachineProductionData>
    {
        public MachineProductionFilterSpecification(DateOnly? date, DateOnly? startDate = null, DateOnly? endDate = null)
            : base(x =>
                (!date.HasValue || x.Date == date.Value) &&
                (!startDate.HasValue || x.Date >= startDate.Value) &&
                (!endDate.HasValue || x.Date <= endDate.Value)
            )
        {
            AddOrderBy(x => x.MachineName);
        }
    }
}
