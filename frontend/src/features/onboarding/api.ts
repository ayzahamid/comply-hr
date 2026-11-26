import { mutate, readData, request } from '../../app/api'

export type RegistrationOptions = {
  countries: { code: string; name: string }[]
  currencies: string[]
  default_currency: string
}

export type Registration = {
  organization: {
    name: string
    industry: string
    country_code: string
    reporting_currency: string
  }
  administrator: {
    first_name: string
    last_name: string
    email_address: string
    password: string
    password_confirmation: string
  }
}

export type RegistrationStatus = {
  status:
    | 'email_unverified'
    | 'organization_pending'
    | 'organization_rejected'
    | 'organization_suspended'
    | 'organization_active'
  organization: { name: string }
  can_resend_verification: boolean
}

export async function registrationOptions(signal: AbortSignal) {
  return readData<RegistrationOptions>(
    await request('/registration_options', { signal }),
  )
}

export async function registerOrganization(registration: Registration) {
  await mutate('/organization_registrations', 'POST', registration)
}

export async function registrationStatus(signal: AbortSignal) {
  return readData<RegistrationStatus>(
    await request('/registration_status', { signal }),
  )
}

export async function verifyEmail(token: string) {
  return readData<RegistrationStatus>(
    await mutate('/email_verification', 'POST', { token }),
  )
}

export async function resendVerification() {
  await mutate('/email_verification/resend', 'POST')
}

export async function requestPasswordReset(email_address: string) {
  await mutate('/password_resets', 'POST', { email_address })
}

export async function resetPassword(
  token: string,
  password: string,
  password_confirmation: string,
) {
  await mutate('/password_reset', 'PATCH', {
    token,
    password,
    password_confirmation,
  })
}

export type InvitationPreview = {
  organization: { name: string }
  email_address: string
  role: { name: string }
}

export async function previewInvitation(token: string) {
  return readData<InvitationPreview>(
    await mutate('/invitation_acceptance/preview', 'POST', { token }),
  )
}

export async function acceptInvitation(
  token: string,
  details: {
    first_name: string
    last_name: string
    password: string
    password_confirmation: string
  },
) {
  await mutate('/invitation_acceptance', 'POST', { token, ...details })
}
