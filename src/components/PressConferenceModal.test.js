import React from 'react';
import{create,act}from'react-test-renderer';
import{it,expect,vi}from'vitest';
import{PressConferenceModal}from'./PressConferenceModal';
import{pickQuestion}from'../engine/pressConference';
it('keeps the selection retryable until annual persistence succeeds and fences duplicate answers',async()=>{
 vi.useFakeTimers();let view,resolve;const onAnswer=vi.fn(()=>new Promise(r=>{resolve=r;}));
 try{
 act(()=>{view=create(React.createElement(PressConferenceModal,{event:pickQuestion(27),onAnswer}));});
 const buttons=()=>view.root.findAllByType('button');act(()=>buttons()[0].props.onClick());
 act(()=>{buttons().at(-1).props.onClick();buttons().at(-1).props.onClick();});expect(buttons().at(-1).props.disabled).toBe(true);
 await act(async()=>{await vi.advanceTimersByTimeAsync(900);});expect(onAnswer).toHaveBeenCalledTimes(1);
 await act(async()=>{resolve(false);});expect(view.root.findAllByProps({role:'alert'})).toHaveLength(1);expect(buttons().at(-1).props.disabled).toBe(false);
 act(()=>buttons().at(-1).props.onClick());await act(async()=>{await vi.advanceTimersByTimeAsync(900);});await act(async()=>{resolve(true);});expect(onAnswer).toHaveBeenCalledTimes(2);
 }finally{if(view)act(()=>view.unmount());vi.useRealTimers();}
});
it('offers recovery inside the blocking modal instead of sending another answer',async()=>{
 let view;const onRecover=vi.fn(async()=>({ok:true})),onAnswer=vi.fn();
 try{act(()=>{view=create(React.createElement(PressConferenceModal,{event:pickQuestion(27),onAnswer,onRecover,needsRecovery:true}));});
 const buttons=view.root.findAllByType('button');expect(buttons.at(-1).props.disabled).toBe(false);
 await act(async()=>{buttons.at(-1).props.onClick();});expect(onRecover).toHaveBeenCalledTimes(1);expect(onAnswer).not.toHaveBeenCalled();
 }finally{if(view)act(()=>view.unmount());}
});
it('starts annual persistence at click time and blocks answers during other saves',async()=>{
 let view,resolve;const onAnswer=vi.fn(()=>new Promise(r=>{resolve=r;}));
 try{
 act(()=>{view=create(React.createElement(PressConferenceModal,{event:pickQuestion(27),onAnswer,persistImmediately:true,savePending:true}));});
 expect(view.root.findAllByType('button').at(-1).props.disabled).toBe(true);
 act(()=>view.update(React.createElement(PressConferenceModal,{event:pickQuestion(27),onAnswer,persistImmediately:true,savePending:false})));
 act(()=>view.root.findAllByType('button')[0].props.onClick());act(()=>view.root.findAllByType('button').at(-1).props.onClick());
 expect(onAnswer).toHaveBeenCalledTimes(1);expect(view.root.findAllByType('button').at(-1).props.disabled).toBe(true);
 await act(async()=>{resolve(true);});
 }finally{if(view)act(()=>view.unmount());}
});
