# UI checklist

![Availability view and keyboard focus at 380 px](ui-380.png)

- [x] Color, spacing, fonts and radius use CSS custom properties. How I checked: inspected public/style.css.
- [x] The sign-in page and workspace fit at 380 px. How I checked: Chromium compared the document scroll width to the viewport.
- [x] The pages fit at 768 px. How I checked: the same browser assertion ran at 768 px.
- [x] The pages fit at 1280 px. How I checked: the same browser assertion ran at 1280 px.
- [x] Native controls support keyboard actions. How I checked: Chromium used Tab and Enter on sign-in and Enter for booking and cancellation.
- [x] Keyboard focus has a visible outline. How I checked: inspected the computed outline of the focused field and captured the narrow layout.
- [x] Core text and button color pairs meet 4.5:1. How I checked: Chromium calculated the contrast from rendered CSS values using the WCAG relative luminance formula.
- [x] Loading states are announced. How I checked: the browser waited for the pending model message before releasing the HTTP request.
- [x] Availability has an empty state. How I checked: the browser selected a Saturday and checked the displayed sentence.
- [x] Errors are readable. How I checked: the browser tried a wrong password and intercepted an availability request with a 503.
- [x] Success states are readable. How I checked: the browser checked the booking, cancellation and inventory confirmation messages.
- [x] The suggestion fallback is visible. How I checked: the browser ran without a Gemini key and checked the fallback message and returned booking action.

The full keyboard tour on a real Render deployment remains pending.
