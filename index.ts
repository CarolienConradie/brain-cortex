import { registerRootComponent } from 'expo';

import Bootstrap from './src/Bootstrap';

// registerRootComponent calls AppRegistry.registerComponent('main', ...) and
// sets up the environment for Expo Go and native builds alike. Bootstrap picks
// the colour scheme first, then loads App.
registerRootComponent(Bootstrap);
