import { Check } from '@phosphor-icons/react'
import type { Subject } from '../api/content'
import { card } from '../components/ui/card'
import { chip } from '../components/ui/chip'
import { segment } from '../components/ui/segment'
import {
  MAX_GAME_SUBJECTS,
  MIN_GAME_SUBJECTS,
  QUESTION_COUNTS,
  QUESTION_SECONDS,
  toggleGameSubject,
  type GameSettings,
} from './codeGameSettings'

const LEGEND = 'mb-2 text-[1.0625rem] font-black tracking-[-0.0125rem]'
const SMALL_LEGEND = 'mb-2 text-[0.9375rem] font-black'

const ROLES = [
  { hostPlays: true, label: 'Je joue' },
  { hostPlays: false, label: 'Je présente' },
]

/**
 * Les réglages d'une partie à code (ADR 0080), les mêmes avant de la créer et dans sa salle d'attente : de un à cinq
 * sujets publiés, le nombre de questions, le temps par question, le rôle de l'hôte, qui joue ou présente la partie sur
 * un écran sans y répondre, et « Ouverte aux invités » (ADR 0082) : sans lui, il faut un compte pour rejoindre.
 *
 * @param subjects les sujets publiés, dans l'ordre où les proposer
 * @param keepOne en salle d'attente, le dernier sujet ne se décoche pas : une partie en a toujours un
 */
export function GameSettingsFields({
  subjects,
  value,
  onChange,
  keepOne = false,
}: {
  subjects: Subject[]
  value: GameSettings
  onChange: (settings: GameSettings) => void
  keepOne?: boolean
}) {
  const full = value.subjects.length >= MAX_GAME_SUBJECTS
  const last = keepOne && value.subjects.length <= MIN_GAME_SUBJECTS
  return (
    <>
      <fieldset aria-describedby="game-subjects-hint">
        <legend className={LEGEND}>Les sujets</legend>
        <div className="flex flex-wrap gap-2">
          {subjects.map((subject) => {
            const on = value.subjects.includes(subject.slug)
            return (
              <button
                key={subject.slug}
                type="button"
                aria-pressed={on}
                disabled={on ? last : full}
                onClick={() =>
                  onChange({ ...value, subjects: toggleGameSubject(value.subjects, subject.slug) })
                }
                className={`${chip({ selected: on, door: 'play' })} ${on ? '' : 'disabled:opacity-50'}`}
              >
                {on && <Check weight="bold" aria-hidden className="size-4" />}
                {subject.title}
              </button>
            )
          })}
        </div>
        <p id="game-subjects-hint" className="mt-2 text-[0.8125rem] font-bold text-ink-muted">
          {value.subjects.length === 0
            ? 'Choisis au moins un sujet.'
            : `De ${MIN_GAME_SUBJECTS} à ${MAX_GAME_SUBJECTS} sujets : leurs questions passent à tour de rôle.`}
        </p>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <fieldset>
          <legend className={SMALL_LEGEND}>Questions</legend>
          <div className="grid grid-cols-3 gap-1.5">
            {QUESTION_COUNTS.map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={value.questionCount === count}
                onClick={() => onChange({ ...value, questionCount: count })}
                className={segment({ selected: value.questionCount === count, door: 'play' })}
              >
                {count}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className={SMALL_LEGEND}>Temps par question</legend>
          <div className="grid grid-cols-3 gap-1.5">
            {QUESTION_SECONDS.map((seconds) => (
              <button
                key={seconds}
                type="button"
                aria-pressed={value.questionSeconds === seconds}
                onClick={() => onChange({ ...value, questionSeconds: seconds })}
                className={segment({ selected: value.questionSeconds === seconds, door: 'play' })}
              >
                {seconds} s
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset aria-describedby="game-role-hint">
        <legend className={SMALL_LEGEND}>Ton rôle</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {ROLES.map((role) => (
            <button
              key={role.label}
              type="button"
              aria-pressed={value.hostPlays === role.hostPlays}
              onClick={() => onChange({ ...value, hostPlays: role.hostPlays })}
              className={segment({ selected: value.hostPlays === role.hostPlays, door: 'play' })}
            >
              {role.label}
            </button>
          ))}
        </div>
        <p id="game-role-hint" className="mt-2 text-[0.8125rem] font-bold text-ink-muted">
          {value.hostPlays
            ? 'Tu réponds aux questions, comme les autres.'
            : 'Tu montres la partie sur un grand écran, sans y répondre.'}
        </p>
      </fieldset>

      <div className={`flex items-center gap-3 px-4 py-3.5 ${card()}`}>
        <div className="flex-1">
          <p id="game-guests" className="font-black">
            Ouverte aux invités
          </p>
          <p
            id="game-guests-hint"
            className="mt-0.5 text-[0.8125rem] leading-[1.4] font-bold text-ink-muted"
          >
            {value.guestsAllowed
              ? 'On rejoint sans compte, avec un pseudo.'
              : 'Il faut un compte pour rejoindre.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={value.guestsAllowed}
          aria-labelledby="game-guests"
          aria-describedby="game-guests-hint"
          onClick={() => onChange({ ...value, guestsAllowed: !value.guestsAllowed })}
          className={`flex h-[2.125rem] w-[3.625rem] shrink-0 rounded-full p-1 ${value.guestsAllowed ? 'justify-end bg-ink' : 'justify-start bg-line-strong'}`}
        >
          <span className="size-[1.625rem] rounded-full bg-surface" />
        </button>
      </div>
    </>
  )
}
