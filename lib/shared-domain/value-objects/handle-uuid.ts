// note :- this file is temporary to handle uuid. we will remove this later

export function getUUIDValue(uuid: string | { attributes: { value: string } }): string {
  if (typeof uuid === 'string') return uuid;
  if (typeof uuid === 'object' && uuid?.attributes?.value) return uuid.attributes.value;
  throw new Error('Invalid UUID format');
}