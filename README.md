# Rest In Peace Breakers (RIP)

A 2D game project built using **Pixi.js, React, TypeScript, and the
RUN.game SDK**.

**Play the Game:** [Rest In Peace Breakers -- Play on
RUN.world](https://run.world/braveviking732/rest-in-peace-breakers-rip?analytics_source=profile)

**GitHub Repository:**
[Amazing-Anu16/Rest_In_Peace_Breakers](https://github.com/Amazing-Anu16/Rest_In_Peace_Breakers)

## About the Project

Rest In Peace Breakers (RIP) is a 2D game project developed using the
RUN.game platform. The project uses Pixi.js for rendering game graphics
and React for building the user interface.

I started this project using the RUN.game starter template and am
working on customizing it into my own game. The main idea is to build a
fun and interactive gaming experience while exploring game development,
UI design, and API integration.

## Tech Stack

The project uses the following technologies:

-   **Pixi.js v8** -- For 2D graphics and game rendering.
-   **React 19** -- For building the user interface.
-   **TypeScript** -- For writing structured and type-safe code.
-   **Tailwind CSS v4** -- For styling.
-   **Vite** -- For development and building the application.
-   **RundotGameAPI SDK** -- For integrating with the RUN.game platform.

## Project Structure

Here is a brief overview of the important files and folders:

``` text
public/                  # Static assets used in the game
rundot/                  # RUN.game CLI configuration
src/
├── assets/              # Game assets and asset loading
├── game/                # Pixi.js game logic and scenes
├── sdk/                 # RUN.game SDK initialization
├── state/               # Application state management
├── styles/              # Application styles
├── ui/                  # React UI components
└── main.tsx             # Main application entry point

index.html               # Main HTML file
package.json             # Project dependencies and scripts
vite.config.ts           # Vite configuration
tsconfig.json            # TypeScript configuration
README.md                # Project documentation
```

## Getting Started

If you want to run this project locally, follow these steps.

### Prerequisites

Make sure you have the following installed:

-   Node.js 18 or newer
-   npm
-   RUN.game CLI

### Installation

**1. Clone the repository**

``` bash
git clone https://github.com/Amazing-Anu16/Rest_In_Peace_Breakers.git
```

**2. Navigate to the project directory**

``` bash
cd Rest_In_Peace_Breakers
```

**3. Install dependencies**

``` bash
npm install
```

**4. Start the development server**

``` bash
npm run dev
```

The application should start at:

``` text
http://localhost:5173
```

## Building and Deployment

To create a production build, run:

``` bash
npm run build
```

To deploy the game to RUN.game, make sure you have installed the
RUN.game CLI and logged in:

``` bash
rundot login
rundot deploy
```

## RUN.game Resources

I referred to the following resources while setting up the project:

-   [RUN.game Developer
    Documentation](https://series-1.gitbook.io/rundot-docs)
-   [RUN.game CLI
    Releases](https://github.com/series-ai/rundot-cli-releases)

## What I Learned

Through this project, I am getting hands-on experience with:

-   Building 2D games using Pixi.js.
-   Connecting React components with a game rendering engine.
-   Working with TypeScript and modern frontend tools.
-   Understanding SDK integration and game lifecycle management.
-   Building and deploying applications on the RUN.game platform.

------------------------------------------------------------------------

**Thanks for checking out Rest In Peace Breakers (RIP)!**
