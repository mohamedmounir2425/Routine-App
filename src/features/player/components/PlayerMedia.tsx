import React from 'react';
import { Segmented } from 'antd';
import { Exercise } from '../../../types';
import { ExerciseAnimation } from '../../../components/player/ExerciseAnimation';
import { buildWorkoutVideoUrl } from '../../../utils/youtube';
interface Props {
  currentExercise: Exercise; viewMode: 'video' | 'animation'; onSetViewMode: (mode: 'video' | 'animation') => void;
  isTvMode: boolean; iframeRef: React.Ref<HTMLIFrameElement>; workoutVideoAutoplay?: boolean;
  workoutVideoMuted?: boolean; workoutVideoLoop?: boolean; paused?: boolean;
}
export const PlayerMedia: React.FC<Props> = ({ currentExercise, viewMode, onSetViewMode, iframeRef,
  workoutVideoAutoplay = true, workoutVideoMuted = true, workoutVideoLoop = true, paused = false }) => {
  return <div className="relative h-full w-full overflow-hidden">
    {currentExercise.videoUrl && <div className="absolute top-3 inset-x-0 z-10 flex justify-center">
      <Segmented aria-label="طريقة عرض الحركة" value={viewMode} onChange={value => onSetViewMode(value as 'video' | 'animation')}
        options={[{ value: 'animation', label: 'حركة التمرين (GIF)' }, { value: 'video', label: 'فيديو' }]} />
    </div>}
    {viewMode === 'video' && currentExercise.videoUrl ? <iframe ref={iframeRef}
      src={buildWorkoutVideoUrl(currentExercise.videoUrl, { autoplay: workoutVideoAutoplay, mute: workoutVideoMuted, loop: workoutVideoLoop })}
      onLoad={event => { if (paused) event.currentTarget.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: '' }), new URL(event.currentTarget.src).origin); }}
      title={currentExercise.name} className="h-full w-full border-0 bg-black" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
      : <ExerciseAnimation exercise={currentExercise} slug={currentExercise.animationSlug || currentExercise.id} category={currentExercise.category}
          paused={paused} className="h-full w-full p-3 pt-6" />}
  </div>;
};
