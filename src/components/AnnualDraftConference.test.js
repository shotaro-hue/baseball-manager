import React from 'react';
import { act, create } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import AnnualDraftConference from './AnnualDraftConference';
import { draftFixture } from '../engine/__tests__/fixtures/annualDraftWorld';
import { annualDraftRequest, reduceAnnualDraftRequest } from '../engine/annualDraft';

const text = n => typeof n === 'string' ? n : (n.children ?? []).map(text).join('');
it.each(['zero-index', 'assignments', 'confirmed', 'done'])('offers resume for a legacy %s conference instead of an unusable start', async kind => {
  const w = draftFixture();
  delete w.offseasonPlan.draftRules;
  if (kind === 'zero-index') w.offseasonPlan.draftViews = { draft: { pickIdx: 0 } };
  if (kind === 'assignments') w.offseasonPlan.draftViews = { draft: { drafted: { rookie: 0 } } };
  if (kind === 'confirmed') w.offseasonPlan.draftViews = { lottery: { confirmedPicks: { 0: 'rookie' } } };
  if (kind === 'done') w.offseasonPlan.draftViews = { draft: { done: true } };
  const prepared = reduceAnnualDraftRequest(w, annualDraftRequest(w, { type: 'prepare' }));
  expect(prepared.ok, prepared.error).toBe(true);
  const handleAnnualDraft = vi.fn(async () => ({ ok: true }));
  let view;
  act(() => { view = create(React.createElement(AnnualDraftConference, { gs: prepared.world, os: { handleAnnualDraft } })); });
  try {
    const buttons = view.root.findAllByType('button');
    expect(buttons.some(b => text(b) === '正式ドラフトを開始する')).toBe(false);
    const resume = buttons.find(b => text(b) === '保存済みの会議を再開する');
    expect(resume.props.disabled).toBeFalsy();
    await act(async () => { await resume.props.onClick(); });
    expect(handleAnnualDraft).toHaveBeenCalledWith({ type: 'resume' });
  } finally { act(() => view.unmount()); }
});
