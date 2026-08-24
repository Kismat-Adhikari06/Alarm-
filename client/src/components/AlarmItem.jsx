import React from 'react';
import Toggle from './Toggle';
import { TrashIcon, CopyIcon, PencilIcon } from './Icons';
import { formatTime, repeatText, nextTrigger, countdownText } from '../timeUtils';

/** A single row in the alarms list. */
export default function AlarmItem({ alarm, timeFormat, now, onEdit, onToggle, onDuplicate, onDelete }) {
  const next = alarm.enabled ? nextTrigger(alarm, now) : null;
  return (
    <div
      className={'alarm-card' + (alarm.enabled ? '' : ' disabled')}
      onClick={() => onEdit(alarm)}
    >
      <div className="alarm-info">
        <div className="alarm-topline">
          <span className="alarm-time">{formatTime(alarm.time, timeFormat === '24h')}</span>
          <span className="alarm-countdown">
            {next ? countdownText(next, now) : alarm.enabled ? 'No upcoming ring' : 'Off'}
          </span>
        </div>
        <div className="alarm-sub">{alarm.label || 'Alarm'}</div>
        <div className="alarm-days">
          {repeatText(alarm.repeatDays)}
          {alarm.dismissMethod === 'math' && ' · Math mission'}
          {alarm.dismissMethod === 'quiz' && ' · Quiz mission'}
        </div>
      </div>

      <div className="alarm-side" onClick={(e) => e.stopPropagation()}>
        <Toggle checked={alarm.enabled} onChange={(v) => onToggle(alarm, v)} label={`Toggle ${alarm.label || 'alarm'}`} />
        <div className="alarm-actions">
          <button className="icon-btn" aria-label="Edit alarm" onClick={() => onEdit(alarm)}><PencilIcon /></button>
          <button className="icon-btn" aria-label="Duplicate alarm" onClick={() => onDuplicate(alarm)}><CopyIcon /></button>
          <button className="icon-btn danger" aria-label="Delete alarm" onClick={() => onDelete(alarm)}><TrashIcon /></button>
        </div>
      </div>
    </div>
  );
}
