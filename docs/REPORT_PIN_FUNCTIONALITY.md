# Report Pin Functionality

## Overview
The Reports page now includes a pin functionality that allows users to mark their frequently used reports for quick access.

## Features

### 📌 Pin/Unpin Reports
- **Pin Icon**: Hover over any report card to see the pin icon in the top-right corner
- **Click to Pin**: Click the pin icon to pin/unpin a report
- **Visual Feedback**: 
  - Pinned reports show a filled pin icon (always visible)
  - Unpinned reports show an outline pin icon (visible on hover)
  - Pinned cards have a subtle ring border for easy identification
  - Icon background changes to highlight pinned status

### 🔝 Pinned Reports Section
- **Top Position**: Pinned reports appear in a dedicated section at the top of the page
- **Quick Access**: All your pinned reports are grouped together for easy access
- **Counter**: Shows the number of pinned reports
- **Persistent**: Pins are saved to localStorage and persist across sessions

## How to Use

### Pinning a Report
1. Navigate to the Reports page
2. Hover over any report card
3. Click the pin icon (📌) in the top-right corner
4. The report will be added to the "Pinned Reports" section at the top

### Unpinning a Report
1. Click the filled pin icon on any pinned report
2. The report will be removed from the "Pinned Reports" section
3. It will still be available in its original category section

### Visual Indicators
- **Pinned Cards**: 
  - Show a filled pin icon (always visible)
  - Have a subtle primary-colored ring border
  - Icon background is highlighted
- **Unpinned Cards**: 
  - Show an outline pin icon on hover
  - Standard appearance

## Technical Details

### Storage
- Pins are currently stored in **localStorage** under the key `tmes-pinned-reports`
- Each pin includes:
  - Report ID
  - User ID
  - Grid position (for future dashboard layout)
  - Widget size (for future dashboard layout)
  - Pinned timestamp

### API Ready
The implementation uses a hook-based architecture that's ready to connect to a backend API:
- `usePinnedReports` hook manages all pin operations
- Mock API can be easily replaced with actual API calls
- Supports:
  - Fetching pinned reports
  - Adding/removing pins
  - Updating layout positions

### Context Provider
The pin functionality is provided through `PinnedReportsContext`:
- Available throughout the application
- Can be used in other components (e.g., Dashboard, Sidebar)
- Provides:
  - `pinnedReports`: Array of pinned report data
  - `pinnedReportDefinitions`: Full report definitions with pin data
  - `isPinned(reportId)`: Check if a report is pinned
  - `togglePin(reportId)`: Pin/unpin a report
  - `updateLayout(pins)`: Update pin positions (for future use)

## Future Enhancements

### Possible Additions
1. **Dashboard Widgets**: Use pinned reports to create a customizable dashboard
2. **Drag & Drop**: Reorder pinned reports
3. **Backend Integration**: Save pins to database per user
4. **Pin Limits**: Set maximum number of pins per user
5. **Pin Categories**: Group pins by category
6. **Quick Actions**: Add quick action buttons to pinned cards
7. **Pin Sharing**: Share pinned report configurations with team members

## User Benefits

1. **Faster Access**: Frequently used reports are always at the top
2. **Personalization**: Each user can customize their report view
3. **Productivity**: Reduces time spent searching for common reports
4. **Visual Organization**: Clear separation between pinned and regular reports
5. **Persistent Preferences**: Pins are saved and restored on page reload

## Keyboard Shortcuts (Future)
- `Ctrl/Cmd + P`: Toggle pin on focused report
- `Ctrl/Cmd + Shift + P`: Clear all pins
- Arrow keys: Navigate between pinned reports

## Accessibility
- Pin buttons have proper ARIA labels
- Keyboard navigation supported
- Screen reader friendly
- High contrast mode compatible
- Toast notifications for pin actions

## Browser Compatibility
- Works in all modern browsers
- Requires localStorage support
- Gracefully degrades if localStorage is unavailable
