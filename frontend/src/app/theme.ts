import { createTheme } from '@mui/material'

export const brand = {
  forest: '#203B2C',
  ink: '#1D2920',
  ivory: '#F8F7F2',
  moss: '#D7E3BD',
  sage: '#E9EDE2',
  outline: '#818A7C',
  focus: '#266345',
  serif: 'Georgia, "Times New Roman", serif',
} as const

export const theme = createTheme({
  spacing: 4,
  shape: { borderRadius: 10 },
  palette: {
    primary: { main: brand.forest, dark: '#14281D', contrastText: '#FFFFFF' },
    secondary: { main: brand.moss, contrastText: brand.ink },
    background: { default: brand.ivory, paper: '#FFFEFC' },
    text: { primary: brand.ink, secondary: '#535E52' },
    divider: '#DADFD3',
    error: { main: '#A52B26' },
    success: { main: '#256548' },
  },
  typography: {
    fontFamily:
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    h1: {
      fontFamily: brand.serif,
      fontSize: 'clamp(2.125rem, 4vw, 3.375rem)',
      fontWeight: 400,
      lineHeight: 1.08,
      letterSpacing: '-0.045em',
    },
    h4: {
      fontSize: '1.75rem',
      fontWeight: 700,
      lineHeight: 1.3,
      letterSpacing: '-0.035em',
    },
    h6: { fontSize: '1.125rem', fontWeight: 700, lineHeight: 1.45 },
    body1: { fontSize: '1rem', lineHeight: 1.55 },
    body2: { fontSize: '0.875rem', lineHeight: 1.55 },
    button: { fontWeight: 650, textTransform: 'none' },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, minHeight: 46, paddingInline: 20 },
      },
    },
    MuiButtonBase: {
      styleOverrides: {
        root: {
          '&.Mui-focusVisible': {
            outline: '2px solid ' + brand.focus,
            outlineOffset: 3,
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          backgroundColor: '#FFFEFC',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: brand.outline },
          '&.Mui-focused:not(.Mui-error) .MuiOutlinedInput-notchedOutline': {
            borderColor: brand.focus,
          },
        },
        input: { paddingBlock: 13 },
      },
    },
    MuiAlert: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { alignItems: 'center' } },
    },
  },
})
