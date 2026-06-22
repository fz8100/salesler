# Salesler UI/UX Design System Specification

This document provides a highly detailed architectural blueprint for the Salesler CRM frontend. The design language moves away from basic boilerplate and adopts a premium, modern, "soft-minimalist" aesthetic inspired by top-tier Dribbble mockups.

Apply these specifications globally across all React/Vue components and Tailwind CSS configurations.

## 1. Core Design Philosophy & Global Tokens

The UI is defined by friendly, rounded geometry, lots of whitespace, and a mix of clean white surfaces with striking dark/gradient accent cards.

- **Corner Radii:** Extremely rounded.
  - Cards/Containers: `24px` (`rounded-3xl` in Tailwind).
  - Buttons/Inputs/Tags: Pill-shaped (`rounded-full` or `9999px`).
  - Inner elements (like thumbnails): `12px` (`rounded-xl`).
- **Shadows:** Soft, diffuse, and large. Avoid harsh, tight shadows.
  - Cards: `box-shadow: 0 10px 40px -10px rgba(0,0,0,0.04)`.
- **Spacing (Padding/Margins):** Generous. Standard card padding is `24px` to `32px`.
- **Borders:** Most cards do not use borders, relying on shadows. If a border is needed, it must be ultra-faint (e.g., `1px solid #F3F4F6`).

## 2. Color Palette

Configure your theme provider or Tailwind config with these specific hex values.

### Base & Surfaces

- **App Background:** `#F3F4F6` (Very light gray, keeps the app feeling airy).
- **Primary Card Surface:** `#FFFFFF` (Pure white).
- **Dark Accent Surface (for specific KPI cards or Sidebar):** `#18181B` (Deep charcoal/almost black).

### Accents & Gradients

- **Primary Brand Accent:** `#A855F7` (Soft Purple). Used for primary buttons, active states, and main chart bars.
- **Secondary Brand Accent:** `#3B82F6` (Bright Blue).
- **Tertiary Accents (for charts):** `#F97316` (Orange) and `#14B8A6` (Teal).
- **Premium Gradients (Use for standalone KPI cards):**
  - _Revenue Card:_ Linear gradient from soft purple (`#C084FC`) to peach (`#FDBA74`).
  - _Orders Card:_ Linear gradient from warm peach (`#FFEDD5`) to soft tan.

### Semantic/Status Colors

- **Success:** Text `#16A34A`, Background `#DCFCE7`.
- **Warning/Refund:** Text `#DC2626`, Background `#FEE2E2`.
- **Pastel Backgrounds (for task lists):** Extremely diluted primary colors (e.g., a card with 5% opacity orange, red, or blue background).

### Typography Colors

- **Primary Text (Headings, Key Numbers):** `#111827` (Near black).
- **Secondary Text (Labels, Subtitles, Table Headers):** `#6B7280` (Muted gray).
- **Inverted Text (on dark/gradient cards):** `#FFFFFF`.

## 3. Typography System

- **Font Family:** Use a clean, modern geometric sans-serif (e.g., **Inter**, **Plus Jakarta Sans**, or **Poppins**).
- **Display KPIs:** `36px` to `48px`, `font-weight: 700` (Bold), tracking `-0.02em`.
- **H1 (Page Titles):** `24px`, `font-weight: 600` (Semi-bold).
- **H2 (Widget Titles):** `16px` or `18px`, `font-weight: 600`.
- **Body:** `14px`, `font-weight: 400` or `500`.
- **Small Labels:** `12px`, `font-weight: 500`.

## 4. Layout Architecture

Implement a fluid dashboard layout using CSS Grid/Flexbox.

### Sidebar (Left)

- **Width:** Can be a thick panel (`260px`) or a collapsed icon-only pillar (`80px`).
- **Background:** Either pure white `#FFFFFF` or deep charcoal `#18181B`.
- **Navigation Items:** Vertically stacked.
- **Active State:** The active menu item must have a pill-shaped background wrapper. If sidebar is dark, use a white or purple pill wrapper. If sidebar is white, use a dark pill wrapper.

### Top Header

- **Height:** `80px`. Background transparent (blends with App Background).
- **Elements:** \* _Left:_ Page Title (e.g., "Overview") and subtitle.
  - _Center:_ Pill-shaped global search bar with a light gray background (`#F3F4F6`), magnifying glass icon on the left.
  - _Right:_ Pill-shaped segmented controls (e.g., "Today | This Week | This Month"), Notification Bell (with a small green or red unread dot), and User Avatar (circular).

### Main Canvas

- CSS Grid, 12-column system, gap `24px`.

## 5. Dashboard Component Specifications

### A. The "Dark/Gradient" KPI Cards (Col span: 3 or 4)

- Instead of standard white cards, use striking visual contrasts for key metrics (Total Customers, Total Revenue).
- **Styling:** `border-radius: 24px`, Text color: White.
- **Backgrounds:** Use the `#18181B` deep charcoal or the Premium Gradients listed in Section 2.
- **Data Vis:** Integrate mini-charts directly into the background of these cards (e.g., a tiny white line-chart curving through the bottom of the gradient card).

### B. Standard White Widgets (Col span varies)

- **Background:** `#FFFFFF`, large rounded corners (`24px`), soft shadow.
- **Header:** Widget title on the top left, an action icon (like an arrow pointing top-right `↗`) or a dropdown filter on the top right.

### C. Chart Styles

- **Bar Charts (Sales Analytics):** Use thick, rounded bars (`border-radius: 8px` on the top corners). Use solid purple for current data, and a striped/hashed pattern for secondary/return data.
- **Donut Charts:** Thick strokes. Use Primary Purple, Dark Charcoal, and Light Gray for the segments. Put the main percentage text perfectly centered inside the donut hole.
- **Line/Area Charts:** Smooth/spline curves. The area under the line should have a vertical linear gradient fading to transparent at the bottom.

### D. Lists & Tables (Recent Activity / Open Tickets)

- **Rows:** Remove heavy borders. Separate rows with ample padding or very faint `1px` lines.
- **Avatars:** Circular, grouped with the person's name (bold) and subtext (gray).
- **Status Tags:** Small text (`12px`), no background, just semantic text colors (Green for "Paid", Red for "Refund").
- **Action Buttons:** Use small, pill-shaped buttons with light gray backgrounds and dark text (e.g., a `Check >` button).

### E. Task/Item Cards (Nested)

- For lists of tasks or projects inside a widget, use smaller cards with soft pastel backgrounds (e.g., 5% opacity red or blue) and `16px` corner radii. Include a circular checkbox icon on the top right of these nested cards.

## 6. Execution Instructions for AI

1.  Initialize Tailwind CSS with the extended color palette, `border-radius` variables, and custom `box-shadow` configurations based on this spec.
2.  Use standard charting libraries (like `Recharts` or `Chart.js`) but override their default styles to remove axes lines, remove grid grids (or make them dashed and ultra-faint), and apply the specific brand colors and thick, rounded visual styles requested.
3.  Ensure all interactive elements (buttons, inputs, list items) have smooth `hover` and `focus` transitions (`transition-all duration-200`).

# Visual Context & Mockup Analysis for Salesler CRM

**To the AI Assistant (DeepSeek):**
This document provides a detailed visual breakdown of the two reference images used to create the Salesler Design System. Because you cannot process the images directly, use this document to understand the exact layout, visual weight, and component structuring of the target design.

---

## 1. Reference Image 1: "Panze Studio" Project Dashboard

**Overall Vibe:** Extremely soft, light, and airy. It uses white cards on a faint blue-grey background with high reliance on pill-shapes and pastel accents.

### Layout & Header

- **Sidebar:** Located on the left. It is minimalist and icon-based. The icons are vertically stacked.
- **Top Header:**
  - Left side features the page title ("Project Dashboard") in a large, clean sans-serif font.
  - Center features a pill-shaped segmented control (Toggle buttons: Today, This Week, [Active: This Month], Reports). The active state is a black pill with white text.
  - Right side features a long, pill-shaped search bar with a magnifying glass icon, followed by circular icon buttons (mail, bell, help, settings) and a user profile with an avatar, name, and role.

### Key Widgets & Components

1. **"My Tasks" Column (Left):**
   - Uses nested, pastel-colored cards (faint orange, blue, pink, green) for individual tasks.
   - Each nested card has a bold title, grey subtitle, an icon/logo on the top left, and a circular checkbox on the top right.
   - Uses a pill-shaped toggle at the top (Today / Tomorrow).
2. **Charts (Center):**
   - **Projects Overview:** A very thick, clean Donut chart using vibrant orange and blue segments against a light grey base. Legend sits below with colored dots.
   - **Income VS Expense:** A smooth line/area chart. The "Income" line is blue with a light blue gradient fill beneath it. The "Expense" line is orange. Grid lines are faint and horizontal only.
3. **"Invoice Overview" (Bottom Center):**
   - Uses thick, rounded horizontal progress bars.
   - Each bar has a distinct vibrant color (Purple for Overdue, Red for Not Paid, Blue for Partially Paid, Green for Fully Paid, Yellow for Draft). Background tracks are light grey.
4. **Lists / Activity (Right):**
   - **My Meetings & Open Tickets:** Stacked card lists.
   - Each item has a user avatar, bold name, grey description text.
   - Features small, pill-shaped action buttons with grey backgrounds and black text (e.g., `Check >`).

---

## 2. Reference Image 2: "Store Overview" Tablet Dashboard

**Overall Vibe:** High-contrast modernism. It mixes standard white widgets with striking dark-mode and gradient cards for premium visual hierarchy.

### Layout & Header

- **Sidebar:** Instead of spanning the full height, the sidebar is a floating, dark grey/black pill-shaped container on the left edge. It contains white icons. The active icon has a soft, glowing background.
- **Top Header:** Very minimal. Just the title "Overview", a subtitle, and right-aligned circular icons (search, notifications with a green badge, and a user avatar).

### Key Widgets & Components

1. **"Sales Analytics" (Main Chart):**
   - A stylized bar chart. The bars have completely rounded tops.
   - **Unique Visual:** The bars are split. The bottom portion is solid purple, and the top portion (representing different data, like returns) features a diagonal striped/hashed pattern in light purple.
   - The tooltip is a dark, rounded rectangle with a small pointer, contrasting heavily against the white background.
2. **High-Contrast KPI Cards (Right Column):**
   - **Total Customers:** A dark card (`#18181B`). Large white text. It includes a mini bar chart where some bars are hashed (diagonal lines) and others are solid white.
   - **Total Revenue:** A gradient card (smooth transition from purple on the left to peach on the right). White text. Features a minimalist, white bar chart integrated directly into the bottom of the card.
   - **Total Orders:** A gradient card (peach to light tan/grey). Dark text. Features a smooth, dark spline line chart spanning the width of the card.
3. **"Top sales by country" (Donut Chart):**
   - A thick donut chart heavily weighted by a dark charcoal/black segment (40%), with smaller light purple and grey segments. Data labels point directly to the segments.
4. **"Last activity" & "Product sales" (Tables/Lists):**
   - No vertical lines, no heavy row borders. Just ample padding.
   - Statuses use semantic text colors natively (e.g., the word "Paid" is green, "Refund" is red).
   - Product rows include a small thumbnail image with `12px` rounded corners.

---

## 3. Summary of Core UI Patterns for the LLM to Replicate

1. **Eliminate Sharp Corners:** Everything must use `rounded-2xl`, `rounded-3xl`, or `rounded-full` (pill shapes). Do not use standard `rounded` or `rounded-md`.
2. **Borders vs. Shadows:** Avoid using solid borders to define cards. Define cards using soft, large-spread background shadows (`shadow-xl` or custom diffuse shadows) on pure white backgrounds.
3. **Semantic Contrast:** Use deep dark grey (`#18181B`) or vibrant gradients for the most important 1-3 metric cards on the page to break up the "sea of white."
4. **Data Visualizations:** Charts must be stylized. Line charts must be `spline` (smooth curves) with gradient fills. Bar charts should have heavily rounded top corners and utilize striped/hashed patterns for secondary datasets to look premium.
