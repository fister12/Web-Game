# Spot the Difference Game

An HTML, CSS, and JavaScript implementation of a JSON-driven "Spot the Difference" game. The game loads its content from `config/game-data.json`, making it easy to swap artwork or adjust difference hotspots without touching the code.

## Features

- Dynamic game title, artwork, and hotspot coordinates sourced from JSON.
- Click-based interactions that highlight located differences on both images.
- Score tracker and celebration message when all differences are found.
- Real-time timer to measure completion speed.
- Settings panel to tweak the current configuration, add/remove difference hotspots, and import/export JSON files.
- Subtle feedback animations and optional chime on successful finds.
- Responsive layout tuned for both desktop and mobile screen sizes.

## Getting Started

### Prerequisites

Any static file server will work. A few options:

- [Vercel](https://vercel.com/) – recommended for deployment.
- `npx serve` (from [vercel/serve](https://github.com/vercel/serve)) for local previews.
- Python 3: `python -m http.server`.

> Loading JSON via `file://` URLs is blocked by browsers. Always run the game through a local or hosted web server.

### Local Development

1. Install dependencies for your preferred static server (if needed).
2. From the project root, run one of the following commands:
   - `npx serve .`
   - `python -m http.server`
3. Open the printed URL in your browser (e.g. `http://localhost:3000`).

### Deploying to Vercel

1. Create a new Vercel project pointing to this repository.
2. Choose the **Static Site** preset; no build step is required.
3. Deploy — Vercel will host the static assets automatically.

## Editing the Game via JSON

The primary configuration lives in `config/game-data.json`:

```json
{
  "gameTitle": "Backyard Spotter",
  "images": {
    "image1": "assets/image1.svg",
    "image2": "assets/image2.svg"
  },
  "imageSize": { "width": 800, "height": 500 },
  "differences": [
    { "id": "sun-color", "x": 70, "y": 40, "width": 140, "height": 140 }
  ]
}
```

- `images.image1` / `images.image2` point to the artwork displayed on the left and right.
- `imageSize` should match the natural dimensions of the images; it is used to scale hotspots as the layout responds.
- Each `differences` entry defines an axis-aligned bounding box (in pixels) relative to the original image dimensions.

### Using the Settings Panel

Click the **Settings** button in the top bar to open an editor that:

- Mirrors the current JSON values.
- Lets you add/remove hotspot rows and adjust coordinates without manually editing the file.
- Supports importing an external JSON file (useful when preparing new puzzles) and exporting the current state.

After making changes, click **Apply Changes** to reload the game with the updated configuration.

## Customisation Tips

- Replace the SVG demo artwork in `assets/` with your own images and update the JSON paths.
- Use the settings panel or edit `game-data.json` directly to update bounding boxes.
- To add more differences, append additional objects to the `differences` array.
- You can disable audio feedback by muting the tab or removing the `playChime` call inside `script.js`.

## Project Structure

```
index.html           # Core markup
styles.css           # Styling for layout, responsiveness, and UI
script.js            # Game logic and settings functionality
config/game-data.json# JSON configuration consumed by the game
assets/              # Sample SVG artwork
```

## License

This project is provided as-is for educational purposes. Replace the demo artwork with your own assets before distributing the game.
