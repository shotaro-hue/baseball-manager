import { annualGameRequest, produceAnnualGames } from '../engine/annualGameProgress';
import { validateSeasonProgressStart, validateSeasonProgressReply } from './seasonProgressProtocol.js';
import {
  simulateSeasonBatch,
  SeasonBatchCancelledError,
} from './seasonBatchCore.js';
import { simulateSingleDay } from './singleDayCore.js';

let activeTaskId = null;
let cancelRequested = false;
let activeProtocol = null;

self.onmessage = (event) => {
  const message = event?.data;
  if (!message || typeof message !== 'object') return;

  try {
    if (message.type === 'CANCEL') {
      if (activeTaskId && message.payload?.taskId === activeTaskId) {
        try {
          validateSeasonProgressReply(message.payload, activeProtocol);
          cancelRequested = true;
        } catch { /* A stale cancel must not cancel another session. */ }
      }
      return;
    }

    if (message.type !== 'START') return;

    const {
      taskId,
      mode = 'batch',
      snapshot,
      count,
      autoManageMyTeam,
      gameContext,
      archiveRunId,
    } = message.payload || {};
    if (!taskId) {
      throw new Error('taskId is required');
    }

    const protocol = validateSeasonProgressStart(message.payload);
    activeTaskId = taskId;
    activeProtocol = protocol;
    cancelRequested = false;

    const commonArgs = {
      archiveRunId,
      isCancelled: () => cancelRequested || activeTaskId !== taskId,
      onProgress: (progress) => {
        if (cancelRequested || activeTaskId !== taskId) return;
        self.postMessage({
          type: 'PROGRESS',
          payload: {
            ...progress,
            taskId,
            protocol,
          },
        });
      },
      onArchiveChunk: (chunk) => {
        if (cancelRequested || activeTaskId !== taskId) return;
        self.postMessage({
          type: 'ARCHIVE_CHUNK',
          payload: {
            taskId,
            protocol,
            chunk,
          },
        });
      },
    };

    const result = protocol.economyMode === 'annual'
      ? produceAnnualGames({ snapshot, request: annualGameRequest(snapshot, mode === 'singleDay' ? 1 : count), ...commonArgs })
      : mode === 'singleDay'
      ? simulateSingleDay({
          snapshot,
          gameContext,
          ...commonArgs,
        })
      : simulateSeasonBatch({
          snapshot,
          count,
          autoManageMyTeam,
          ...commonArgs,
        });

    if (cancelRequested || activeTaskId !== taskId) {
      self.postMessage({ type: 'CANCEL', payload: { taskId, protocol } });
      activeTaskId = null;
      activeProtocol = null;
      return;
    }

    self.postMessage({
      type: 'DONE',
      payload: {
        taskId,
        protocol,
        result,
      },
    });
    activeTaskId = null;
    activeProtocol = null;
  } catch (error) {
    const taskId = message?.payload?.taskId || activeTaskId || null;
    const protocol = message?.payload?.protocol;
    if (error instanceof SeasonBatchCancelledError || cancelRequested) {
      self.postMessage({ type: 'CANCEL', payload: { taskId, protocol } });
    } else {
      self.postMessage({
        type: 'ERROR',
        payload: {
          taskId,
          protocol,
          message: error instanceof Error ? error.message : 'Worker error',
        },
      });
    }
    activeTaskId = null;
    activeProtocol = null;
  }
};
