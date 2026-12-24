import React, { useState } from 'react';
import { CharacterGallery } from './tools/CharacterGallery';
import { StoryboardStageStudio } from './tools/StoryboardStageStudio';
import { MotionLab } from './tools/MotionLab';
import { PlayableGame } from './game/PlayableGame';

type StudioPhaseTab = 'stage1' | 'stage2' | 'stage3' | 'stage4';

export function App(): React.JSX.Element {
  const [phaseTab, setPhaseTab] = useState<StudioPhaseTab>('stage4');
  const [showStudioBar, setShowStudioBar] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('studio') === '1',
  );

  const studioBarVisible = showStudioBar || phaseTab !== 'stage4';

  return (
    <div>
      {/* COLLAPSIBLE DEV STUDIO WORKFLOW BAR (HIDDEN BY DEFAULT IN PURE ARCADE VIEW) */}
      {studioBarVisible && (
        <nav
          className="studio-phase-switcher"
          data-testid="studio-phase-bar"
          aria-label="Studio Workflow Stages"
        >
          <div className="studio-phase-inner">
            <span className="studio-workflow-brand">
              DOOMSDAY COLLISION: MARVEL VS. DC // STUDIO & ARCADE SUITE
            </span>
            <div className="studio-phase-tabs">
              <button
                type="button"
                data-testid="studio-tab-stage1"
                className={`arcade-btn is-small ${
                  phaseTab === 'stage1' ? 'is-active' : ''
                }`}
                onClick={() => setPhaseTab('stage1')}
              >
                Stage 1: Character Bible
              </button>
              <button
                type="button"
                data-testid="studio-tab-stage2"
                className={`arcade-btn is-small ${
                  phaseTab === 'stage2' ? 'is-active' : ''
                }`}
                onClick={() => setPhaseTab('stage2')}
              >
                Stage 2: Storyboard & 4 Stages
              </button>
              <button
                type="button"
                data-testid="studio-tab-stage3"
                className={`arcade-btn is-small ${
                  phaseTab === 'stage3' ? 'is-active' : ''
                }`}
                onClick={() => setPhaseTab('stage3')}
              >
                Stage 3: Motion & Juice Lab
              </button>
              <button
                type="button"
                data-testid="studio-tab-stage4"
                className={`arcade-btn is-small ${
                  phaseTab === 'stage4' ? 'is-export' : ''
                }`}
                onClick={() => setPhaseTab('stage4')}
              >
                ★ Stage 4: PLAY FULL GAME
              </button>
              <button
                type="button"
                data-testid="close-studio-suite-btn"
                className="arcade-btn is-small"
                onClick={() => {
                  setPhaseTab('stage4');
                  setShowStudioBar(false);
                }}
              >
                ✕ Pure Arcade View
              </button>
            </div>
          </div>
        </nav>
      )}

      {phaseTab === 'stage1' ? (
        <CharacterGallery />
      ) : phaseTab === 'stage2' ? (
        <div className="gallery-shell">
          <StoryboardStageStudio />
        </div>
      ) : phaseTab === 'stage3' ? (
        <div className="gallery-shell">
          <MotionLab />
        </div>
      ) : (
        <div className="gallery-shell">
          <PlayableGame
            studioOpen={studioBarVisible}
            onToggleStudio={() => setShowStudioBar((prev) => !prev)}
          />
        </div>
      )}
    </div>
  );
}

export default App;
