import { mutate, readData, request } from '../../app/api'

export const classificationKinds = ['departments', 'job_titles'] as const
export type ClassificationKind = (typeof classificationKinds)[number]

export type Classification = {
  id: number
  name: string
  employee_count: number
}

export const classificationLabels = {
  departments: { title: 'Department', plural: 'Departments' },
  job_titles: { title: 'Job title', plural: 'Job titles' },
} satisfies Record<ClassificationKind, { title: string; plural: string }>

export const classificationKey = (kind: ClassificationKind) =>
  ['classifications', kind] as const

export async function listClassifications(
  kind: ClassificationKind,
  signal: AbortSignal,
) {
  return readData<Classification[]>(await request('/' + kind, { signal }))
}

export async function createClassification(
  kind: ClassificationKind,
  name: string,
) {
  return readData<Classification>(await mutate('/' + kind, 'POST', { name }))
}

export async function renameClassification(
  kind: ClassificationKind,
  id: number,
  name: string,
) {
  return readData<Classification>(
    await mutate('/' + kind + '/' + String(id), 'PATCH', { name }),
  )
}

export async function deleteClassification(
  kind: ClassificationKind,
  id: number,
) {
  await mutate('/' + kind + '/' + String(id), 'DELETE')
}

// Rails returns attribute messages without the attribute name.
export function serverFieldMessage(label: string, message: string) {
  const text = `${label} ${message}`
  return /[.!?]$/.test(text) ? text : text + '.'
}
