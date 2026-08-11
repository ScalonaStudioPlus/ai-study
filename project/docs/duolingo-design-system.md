# Duolingo Design System Specification

A complete specification for replicating Duolingo's design language in any app.

## 1. Color System

### Core Brand Colors
| Name | Hex | Usage |
|------|-----|-------|
| Feather Green | `#58CC02` | Primary brand color. Buttons, active states, success |
| Mask Green | `#89E219` | Secondary green, backgrounds for green elements |
| Eel | `#4B4B4B` | Primary text color |
| Snow | `#FFFFFF` | Primary background color |

### Secondary Colors
| Name | Hex | Usage |
|------|-----|-------|
| Macaw (Blue) | `#1CB0F6` | Info, secondary actions, progress |
| Cardinal (Red) | `#FF4B4B` | Errors, destructive actions, streak fire |
| Bee (Yellow) | `#FFC800` | Achievements, highlights, XP |
| Fox (Orange) | `#FF9600` | Warnings, streaks |
| Beetle (Purple) | `#CE82FF` | Special content, premium features |
| Humpback (Dark Blue) | `#2B70C9` | Deep accents, links |

### Neutrals
| Name | Hex | Usage |
|------|-----|-------|
| Eel | `#4B4B4B` | Headings, primary text |
| Wolf | `#777777` | Secondary text |
| Hare | `#AFAFAF` | Tertiary text, placeholders |
| Swan | `#E5E5E5` | Borders, dividers |
| Polar | `#F7F7F7` | Surface backgrounds, cards |
| Snow | `#FFFFFF` | Main background |

### Button Color Convention
- **Primary action**: Feather Green `#58CC02` with white text
- **Secondary action**: Macaw Blue `#1CB0F6` with white text
- **Danger**: Cardinal `#FF4B4B` with white text
- **Disabled**: Swan `#E5E5E5` with Hare `#AFAFAF` text
- **Ghost/Text**: Transparent with colored text

## 2. Typography

### Font Families
- **Feather Bold** (brand font): Headlines, large display. Substitute: **Nunito Black/ExtraBold**
- **DIN Next Rounded** (body font): Body text, UI labels. Substitute: **Nunito Regular/Medium/Bold**

### Font Mapping (using Nunito)
| Token | Family | Weight | Size | Usage |
|-------|--------|--------|------|-------|
| display | Nunito | 800 (ExtraBold) | 32-40px | Screen titles, hero numbers |
| heading | Nunito | 800 (ExtraBold) | 24-28px | Section headers |
| title | Nunito | 700 (Bold) | 18-20px | Card titles, button text |
| body | Nunito | 400 (Regular) | 15-16px | Body text |
| label | Nunito | 700 (Bold) | 14px | Tab labels, badges |
| caption | Nunito | 400 (Regular) | 12-13px | Helper text, metadata |

### Typography Rules
- Leading: 120% for headings, 140% for body
- Tracking: 0 for body, slightly tight for display
- Never fully justified — left or center only
- Headlines always lowercase (Duolingo convention)
- Never hyphenate

## 3. Shape & Elevation

### Border Radius
| Token | Value | Usage |
|-------|-------|-------|
| button | 16px | All buttons |
| card | 20px | Cards, containers |
| pill | 9999px | Pills, badges, progress bars |
| icon-box | 18px | Icon containers |
| input | 12px | Text inputs |

### Shadow System (Duolingo uses hard, flat shadows)
| Token | Shadow |
|-------|--------|
| button | `0 4px 0 rgba(0,0,0,0.15)` — flat bottom shadow |
| card | `0 2px 0 rgba(0,0,0,0.08)` — subtle flat shadow |
| floating | `0 8px 0 rgba(0,0,0,0.12)` — elevated elements |

**Key principle**: Duolingo uses **flat, hard-edged shadows** (no blur). This creates a "sticker" or "pop-up" effect. Buttons appear to have physical depth.

### Button Shadow Pattern
Every colored button gets a darker version of its color as a flat shadow:
- Green button: `backgroundColor: #58CC02`, shadow: `0 4px 0 #58A700` (darker green)
- Blue button: `backgroundColor: #1CB0F6`, shadow: `0 4px 0 #1899D6`
- Red button: `backgroundColor: #FF4B4B`, shadow: `0 4px 0 #EA2B2B`

## 4. Component Patterns

### Primary Button
```
- Height: 48-56px
- Border radius: 16px
- Background: #58CC02
- Text: #FFFFFF, Nunito Bold, 17px
- Shadow: 0 4px 0 #58A700 (darker green, flat)
- Active state: translateY(2px), shadow reduces to 0 2px 0
- Disabled: #E5E5E5 bg, #AFAFAF text, #D0D0D0 shadow
```

### Stat Card (Streak, Gems, XP)
```
- Background: #FFFFFF
- Border: 2px solid #E5E5E5
- Border radius: 20px
- Layout: icon + number + label, vertical stack
- Icon: 28px, colored per stat type
- Number: Nunito ExtraBold, 24px
- Label: Nunito Bold, 12px, uppercase, #AFAFAF
```

### Learning Path Node (Circular lesson button)
```
- Size: 70-80px circle
- Background: #58CC02 (or color per unit)
- Shadow: 0 6px 0 (darker version of bg color)
- Icon: white, 32px, centered
- Completed: checkmark icon, green
- Current: pulsing border or highlight
- Locked: #E5E5E5 bg, #AFAFAF icon, no shadow
- Border radius: full (circle)
```

### Section Header
```
- Title: Nunito ExtraBold, 22px, #4B4B4B, lowercase
- Optional action: Nunito Bold, 14px, colored
```

### Progress Bar
```
- Height: 16px
- Border radius: full
- Background: #E5E5E5
- Fill: #58CC02 (or relevant color)
- Flat shadow on fill: 0 2px 0 (darker shade)
- Optional zigzag/sawtooth pattern on fill
```

## 5. Layout Principles

### Spacing System (8px base)
| Token | Value |
|-------|-------|
| xs | 4px |
| sm | 8px |
| md | 16px |
| lg | 24px |
| xl | 32px |
| xxl | 48px |

### Screen Structure
- Background: Snow `#FFFFFF` (light) or Polar `#F7F7F7` for sections
- Content padding: 16px horizontal
- Top safe area: 48-60px
- Bottom safe area: 80px (tab bar clearance)

### Learning Path Layout (Home Screen)
- Vertical scrollable path with zigzag offset
- Each node is a circular button
- Nodes alternate left-center-right offset
- Connecting line/dotted path between nodes
- Unit header banner at the start of each unit section
- "Continue" button at top or floating

## 6. Motion & Interaction

### Button Press
- Scale down slightly (0.97)
- Translate Y down by 2px
- Shadow reduces from 4px to 2px
- Duration: 100ms, ease-out

### Lesson Node Tap
- Scale bounce: 1.0 → 1.1 → 1.0
- Duration: 200ms
- Pop-in animation for any tooltip/label

### Page Transitions
- Slide in from right (push)
- Slide out to right (pop)
- Duration: 250ms, ease-in-out

## 7. Voice & Tone

- Friendly, encouraging, playful
- Use lowercase for headlines (Duolingo convention)
- Short, punchy sentences
- Celebratory language for achievements
- Never condescending
- Humor is welcome but never at user's expense

## 8. Iconography

- Use bold, filled icons with rounded corners
- Icons sit inside colored circles/squares
- Standard icon size: 24px (UI), 32px (feature), 48px (hero)
- Stroke width: 2-2.5px for line icons
- White icons on colored backgrounds
