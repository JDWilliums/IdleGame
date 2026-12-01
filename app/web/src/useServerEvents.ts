import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { ExerciseDetail, ServerEvent } from '../../shared/types';

/**
 * Listen to the server's event stream and keep cached data fresh: test runs
 * finishing (even ones triggered by watch mode), and PROGRESS.md changing.
 */
export function useServerEvents() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const source = new EventSource('/api/events');
    const patchExercise = (id: string, patch: Partial<ExerciseDetail>) =>
      queryClient.setQueryData<ExerciseDetail>(['exercise', id], (old) => (old ? { ...old, ...patch } : old));

    source.onmessage = (message: MessageEvent<string>) => {
      let event: ServerEvent;
      try {
        event = JSON.parse(message.data) as ServerEvent;
      } catch {
        return;
      }
      switch (event.type) {
        case 'progress':
          void queryClient.invalidateQueries({ queryKey: ['course'] });
          void queryClient.invalidateQueries({ queryKey: ['doc'] });
          void queryClient.invalidateQueries({ queryKey: ['exercise'] });
          break;
        case 'run-started':
          patchExercise(event.exerciseId, { running: true });
          break;
        case 'run-finished':
          patchExercise(event.exerciseId, { running: false, lastRun: event.run });
          void queryClient.invalidateQueries({ queryKey: ['exercise', event.exerciseId] });
          void queryClient.invalidateQueries({ queryKey: ['course'] });
          break;
        case 'watch':
          patchExercise(event.exerciseId, { watching: event.watching });
          break;
      }
    };
    return () => source.close();
  }, [queryClient]);
}
