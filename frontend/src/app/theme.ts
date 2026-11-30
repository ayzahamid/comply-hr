import '@fontsource-variable/inter'
import { createTheme } from '@mui/material'

export const brand = {
  sidebar: '#0F1729',
  sidebarText: '#C5CBD8',
  sidebarMuted: '#8792A8',
  sidebarActive: 'rgba(255, 255, 255, 0.09)',
  primary: '#3451D1',
  primarySoft: '#EEF1FD',
  track: '#EEF0F4',
  border: '#D0D5DD',
  subtle: '#F9FAFB',
  focus: '#3451D1',
} as const

// Badge colours for statuses: soft background, strong text, and a dot.
export const tones = {
  success: { bgcolor: '#ECFDF3', color: '#067647', borderColor: '#ABEFC6' },
  warning: { bgcolor: '#FFFAEB', color: '#B54708', borderColor: '#FEDF89' },
  danger: { bgcolor: '#FEF3F2', color: '#B42318', borderColor: '#FECDCA' },
  neutral: { bgcolor: '#F2F4F7', color: '#344054', borderColor: '#E4E7EC' },
} as const

const shadow = {
  xs: '0 1px 2px rgba(16, 24, 40, 0.05)',
  sm: '0 1px 3px rgba(16, 24, 40, 0.08), 0 1px 2px rgba(16, 24, 40, 0.04)',
  lg: '0 12px 16px -4px rgba(16, 24, 40, 0.08), 0 4px 6px -2px rgba(16, 24, 40, 0.03)',
  xl: '0 20px 24px -4px rgba(16, 24, 40, 0.1), 0 8px 8px -4px rgba(16, 24, 40, 0.04)',
}
const alertTone = (tone: {
  bgcolor: string
  color: string
  borderColor: string
}) => ({
  backgroundColor: tone.bgcolor,
  color: tone.color,
  borderColor: tone.borderColor,
  '& .MuiAlert-icon': { color: tone.color },
})
const ring = '0 0 0 4px rgba(52, 81, 209, 0.14)'
const font =
  '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", sans-serif'

export const theme = createTheme({
  spacing: 4,
  shape: { borderRadius: 8 },
  palette: {
    primary: {
      main: brand.primary,
      dark: '#2840AE',
      light: brand.primarySoft,
      contrastText: '#FFFFFF',
    },
    secondary: { main: '#475467', contrastText: '#FFFFFF' },
    background: { default: '#F5F6F8', paper: '#FFFFFF' },
    text: { primary: '#101828', secondary: '#475467', disabled: '#98A2B3' },
    divider: '#EAECF0',
    error: { main: '#C4320A', dark: '#9C2A0B' },
    success: { main: '#067647' },
    warning: { main: '#B54708' },
    action: { hover: '#F5F6F8' },
  },
  typography: {
    fontFamily: font,
    h1: {
      fontSize: '1.625rem',
      fontWeight: 650,
      lineHeight: 1.25,
      letterSpacing: '-0.022em',
    },
    h4: {
      fontSize: '1.375rem',
      fontWeight: 650,
      lineHeight: 1.3,
      letterSpacing: '-0.02em',
    },
    h5: { fontSize: '1.125rem', fontWeight: 650, lineHeight: 1.4 },
    h6: {
      fontSize: '1rem',
      fontWeight: 600,
      lineHeight: 1.5,
      letterSpacing: '-0.01em',
    },
    subtitle2: { fontSize: '0.8125rem', fontWeight: 600 },
    body1: { fontSize: '0.9375rem', lineHeight: 1.55 },
    body2: { fontSize: '0.875rem', lineHeight: 1.5 },
    caption: { fontSize: '0.75rem', lineHeight: 1.5 },
    overline: {
      fontSize: '0.6875rem',
      fontWeight: 600,
      letterSpacing: '0.06em',
      lineHeight: 1.6,
    },
    button: { fontWeight: 600, textTransform: 'none', letterSpacing: 0 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          WebkitFontSmoothing: 'antialiased',
          MozOsxFontSmoothing: 'grayscale',
          fontFeatureSettings: '"cv11", "ss01"',
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 8,
          minHeight: 36,
          paddingInline: 14,
          fontSize: '0.875rem',
          whiteSpace: 'nowrap',
        },
        sizeSmall: { minHeight: 30, paddingInline: 10, fontSize: '0.8125rem' },
        sizeLarge: { minHeight: 40, paddingInline: 18, fontSize: '0.9375rem' },
        contained: { boxShadow: shadow.xs },
        outlined: {
          borderColor: brand.border,
          backgroundColor: '#FFFFFF',
          boxShadow: shadow.xs,
          '&:hover': { backgroundColor: brand.subtle },
          '&.MuiButton-colorPrimary': { color: '#344054' },
          '&.MuiButton-colorPrimary:hover': { borderColor: '#98A2B3' },
          '&.MuiButton-colorError': { borderColor: '#FDA29B' },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { borderRadius: 8 } },
    },
    MuiButtonBase: {
      styleOverrides: {
        root: {
          '&.Mui-focusVisible': {
            outline: '2px solid ' + brand.focus,
            outlineOffset: 2,
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          backgroundColor: '#FFFFFF',
          fontSize: '0.9375rem',
          boxShadow: shadow.xs,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: brand.border },
          '&:hover:not(.Mui-disabled):not(.Mui-error) .MuiOutlinedInput-notchedOutline':
            { borderColor: '#98A2B3' },
          '&.Mui-focused:not(.Mui-error)': { boxShadow: ring },
          '&.Mui-focused:not(.Mui-error) .MuiOutlinedInput-notchedOutline': {
            borderColor: brand.primary,
            borderWidth: 1,
          },
          '&.Mui-disabled': { backgroundColor: brand.subtle },
        },
        input: { paddingBlock: 8.5, paddingInline: 12 },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: { fontSize: '0.9375rem', color: '#475467' },
        shrink: { fontWeight: 500 },
      },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { marginInline: 2, fontSize: '0.8125rem' } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: 'none' },
        rounded: { borderRadius: 12 },
        outlined: { borderColor: '#E4E7EC', boxShadow: shadow.xs },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderColor: '#EAECF0',
          fontSize: '0.875rem',
          paddingBlock: 12,
          paddingInline: 16,
        },
        head: {
          backgroundColor: brand.subtle,
          color: '#475467',
          fontSize: '0.75rem',
          fontWeight: 600,
          lineHeight: 1.5,
          letterSpacing: '0.02em',
          whiteSpace: 'nowrap',
          paddingBlock: 10,
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:last-child > td, &:last-child > th[scope="row"]': {
            borderBottom: 0,
          },
          '&.MuiTableRow-hover:hover': { backgroundColor: brand.subtle },
        },
      },
    },
    MuiTableSortLabel: {
      styleOverrides: { root: { '&.Mui-active': { color: '#101828' } } },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 999, fontWeight: 600 },
        sizeSmall: {
          height: 22,
          fontSize: '0.75rem',
          '& .MuiChip-label': { paddingInline: 8 },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 14, boxShadow: shadow.xl },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontSize: '1.0625rem',
          fontWeight: 650,
          letterSpacing: '-0.01em',
          padding: '20px 24px 8px',
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: { root: { padding: '8px 24px 20px' } },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: {
          padding: '14px 24px',
          flexWrap: 'wrap',
          gap: 8,
          borderTop: '1px solid #EAECF0',
          backgroundColor: brand.subtle,
          '& > :not(style) ~ :not(style)': { marginLeft: 0 },
          '& .MuiButton-text.MuiButton-colorPrimary': {
            color: '#344054',
            backgroundColor: '#FFFFFF',
            border: '1px solid ' + brand.border,
            boxShadow: shadow.xs,
            '&:hover': { backgroundColor: brand.subtle },
          },
        },
      },
    },
    MuiBackdrop: {
      styleOverrides: {
        root: {
          '&:not(.MuiBackdrop-invisible)': {
            backgroundColor: 'rgba(16, 24, 40, 0.45)',
            backdropFilter: 'blur(2px)',
          },
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          marginTop: 4,
          borderRadius: 10,
          border: '1px solid #EAECF0',
          boxShadow: shadow.lg,
        },
        list: { padding: 4 },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: { fontSize: '0.875rem', minHeight: 36, borderRadius: 6 },
      },
    },
    MuiAlert: {
      defaultProps: { variant: 'standard' },
      styleOverrides: {
        root: {
          alignItems: 'center',
          borderRadius: 10,
          border: '1px solid',
          '&.MuiAlert-standardSuccess': alertTone(tones.success),
          '&.MuiAlert-standardWarning': alertTone(tones.warning),
          '&.MuiAlert-standardError': alertTone(tones.danger),
          '&.MuiAlert-standardInfo': alertTone({
            bgcolor: brand.primarySoft,
            color: '#2840AE',
            borderColor: '#C7D0F8',
          }),
        },
      },
    },
    MuiLink: {
      defaultProps: { underline: 'hover' },
      styleOverrides: { root: { fontWeight: 550 } },
    },
    MuiAvatar: {
      styleOverrides: {
        root: { fontWeight: 600, fontSize: '0.8125rem' },
        colorDefault: { backgroundColor: brand.primarySoft, color: '#2840AE' },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: '#101828',
          fontSize: '0.75rem',
          borderRadius: 6,
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, minHeight: 40 },
      },
    },
  },
})
