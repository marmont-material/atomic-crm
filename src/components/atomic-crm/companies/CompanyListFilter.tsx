import { Building, Layers, Mail, Truck, Users } from "lucide-react";
import { FilterLiveForm, useGetIdentity, useTranslate } from "ra-core";
import { ToggleFilterButton } from "@/components/admin/toggle-filter-button";
import { SearchInput } from "@/components/admin/search-input";

import { FilterCategory } from "../filters/FilterCategory";
import { useConfigurationContext } from "../root/ConfigurationContext";
import { AccountManagerFilter } from "../sales/AccountManagerInput";
import { getTranslatedCompanySizeLabel } from "./getTranslatedCompanySizeLabel";
import { sizes } from "./sizes";

const COMPANY_TYPES = [
  ["brand", "Brands"],
  ["agency", "Design and sourcing"],
  ["fabric_mill", "Mills"],
] as const;

export const CompanyListFilter = () => {
  const { identity } = useGetIdentity();
  const { companySectors } = useConfigurationContext();
  const translate = useTranslate();
  const translatedSizes = sizes.map((size) => ({
    ...size,
    name: getTranslatedCompanySizeLabel(size, translate),
  }));
  return (
    <div className="w-52 min-w-52 flex flex-col gap-8">
      <FilterLiveForm>
        <SearchInput source="q" />
      </FilterLiveForm>

      <FilterCategory icon={<Mail className="h-4 w-4" />} label="Contacts">
        <ToggleFilterButton
          className="w-full justify-between"
          label="Confirmed contacts"
          value={{ "nb_confirmed_contacts@gt": 0 }}
        />
        <ToggleFilterButton
          className="w-full justify-between"
          label="No contacts"
          value={{ nb_contacts: 0 }}
        />
      </FilterCategory>

      <FilterCategory icon={<Layers className="h-4 w-4" />} label="Type">
        {COMPANY_TYPES.map(([value, label]) => (
          <ToggleFilterButton
            className="w-full justify-between"
            label={label}
            key={value}
            value={{ company_type: value }}
          />
        ))}
        <ToggleFilterButton
          className="w-full justify-between"
          label="Groups"
          value={{ level: "group" }}
        />
        <ToggleFilterButton
          className="w-full justify-between"
          label="Dishang's accounts"
          value={{ dishang: "dishang" }}
        />
      </FilterCategory>

      <FilterCategory
        icon={<Building className="h-4 w-4" />}
        label="resources.companies.fields.size"
      >
        {translatedSizes.map((size) => (
          <ToggleFilterButton
            className="w-full justify-between"
            label={size.name}
            key={size.name}
            value={{ size: size.id }}
          />
        ))}
      </FilterCategory>

      <FilterCategory
        icon={<Truck className="h-4 w-4" />}
        label="resources.companies.fields.sector"
      >
        {companySectors.map((sector) => (
          <ToggleFilterButton
            className="w-full justify-between"
            label={sector.label}
            key={sector.value}
            value={{ sector: sector.value }}
          />
        ))}
      </FilterCategory>

      <FilterCategory
        icon={<Users className="h-4 w-4" />}
        label="resources.companies.fields.sales_id"
      >
        <ToggleFilterButton
          className="w-full justify-between"
          label={translate("crm.common.me")}
          value={{ sales_id: identity?.id }}
        />
        <AccountManagerFilter className="w-full justify-between" />
      </FilterCategory>
    </div>
  );
};
