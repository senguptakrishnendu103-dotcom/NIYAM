/* From Uiverse.io by RiccardoRapelli - https://uiverse.io/RiccardoRapelli/jolly-chicken-91
MIT License, Copyright (c) RiccardoRapelli (Riccardo Rapelli) */
import './themeSwitch.css'

const moonDots = ['1', '2', '3']
const lightRays = ['1', '2', '3']
const darkClouds = ['1', '2', '3']
const lightClouds = ['4', '5', '6']
const stars = ['1', '2', '3', '4']

function CircleDecoration({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="50" />
    </svg>
  )
}

function Star({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 20 20">
      <path d="M 0 10 C 10 10,10 10 ,0 10 C 10 10 , 10 10 , 10 20 C 10 10 , 10 10 , 20 10 C 10 10 , 10 10 , 10 0 C 10 10,10 10 ,0 10 Z" />
    </svg>
  )
}

export function ThemeSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="niyam-sky-switch">
      <input
        aria-label={checked ? 'Switch to light theme' : 'Switch to dark theme'}
        checked={checked}
        className="niyam-sky-switch__input"
        onChange={event => onChange(event.target.checked)}
        type="checkbox"
      />
      <span className="niyam-sky-switch__slider niyam-sky-switch__slider--round">
        <span className="niyam-sky-switch__sun-moon">
          {moonDots.map(number => (
            <CircleDecoration key={`moon-${number}`} className={`niyam-sky-switch__moon-dot niyam-sky-switch__moon-dot--${number}`} />
          ))}
          {lightRays.map(number => (
            <CircleDecoration key={`ray-${number}`} className={`niyam-sky-switch__light-ray niyam-sky-switch__light-ray--${number}`} />
          ))}
          {darkClouds.map(number => (
            <CircleDecoration key={`dark-cloud-${number}`} className={`niyam-sky-switch__cloud niyam-sky-switch__cloud--dark niyam-sky-switch__cloud--${number}`} />
          ))}
          {lightClouds.map(number => (
            <CircleDecoration key={`light-cloud-${number}`} className={`niyam-sky-switch__cloud niyam-sky-switch__cloud--light niyam-sky-switch__cloud--${number}`} />
          ))}
        </span>
        <span className="niyam-sky-switch__stars">
          {stars.map(number => (
            <Star key={`star-${number}`} className={`niyam-sky-switch__star niyam-sky-switch__star--${number}`} />
          ))}
        </span>
      </span>
    </label>
  )
}
