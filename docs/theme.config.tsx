import React from 'react';

const config = {
  logo: <span style={{ fontWeight: 800 }}>🧠 Brain Cortex Docs</span>,
  project: {
    link: 'https://github.com/CarolienConradie/brain-cortex-app',
  },
  docsRepositoryBase: 'https://github.com/CarolienConradie/brain-cortex-app/tree/main/docs',
  primaryHue: 250,
  footer: {
    text: `© ${new Date().getFullYear()} Brain Cortex`,
  },
  head: (
    <>
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <meta name="description" content="Brain Cortex — design system & how the game works." />
      <title>Brain Cortex Docs</title>
    </>
  ),
};

export default config;
