export const MAX_PRESET_NAME_LENGTH = 48
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function isValidName(name: string): boolean {
  return name.length <= MAX_PRESET_NAME_LENGTH && NAME.test(name)
}
