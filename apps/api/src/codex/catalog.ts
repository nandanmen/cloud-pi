import type { Api, Model } from '@earendil-works/pi-ai';

function isModel(value: unknown): value is Model<Api> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    'api' in value &&
    'provider' in value
  );
}

export function modelsFromCatalog(catalog: object): Model<Api>[] {
  const values = Object.values(catalog);
  if (values.length > 0 && values.every(isModel)) return values;
  return values.flatMap((value) =>
    value && typeof value === 'object' ? Object.values(value).filter(isModel) : [],
  );
}
