// Colours follow the NashNeuroSpine website so the app and site feel like one practice.
export const colors = {
  ink: '#34379C', // primary brand indigo
  purple: '#5B2A72',
  violet: '#6B2FA0',
  sky: '#3A8DD0',
  teal: '#2FB896',
  surface: '#F8FAFC',
  surface2: '#E2E8EF',
  stone: '#D7DFE8',
  slate: '#4F5867',
  text: '#1E1747',
  white: '#FFFFFF',
  danger: '#B42318',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 20 } as const;

// Content never stretches edge to edge on a tablet.
export const maxContentWidth = 720;

// WCAG 2.2 target size; patients may have limited dexterity after spinal surgery.
export const minTouchTarget = 48;
