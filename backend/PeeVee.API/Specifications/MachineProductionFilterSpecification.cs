using PeeVee.API.Models.Domain;
using PeeVee.API.Repositories.Specifications;
using System;

namespace PeeVee.API.Specifications
{
    public class MachineProductionFilterSpecification : BaseSpecification<MachineProductionData>
    {
        public MachineProductionFilterSpecification(DateTime? date)
            : base(x =>
                (!date.HasValue || x.Date.Date == date.Value.Date)
            )
        {
            AddOrderBy(x => x.MachineName);
        }
    }
}
