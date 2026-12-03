import { getMessages, type Language } from '@/lib/i18n';

const languages: [Language, string, string][] = [
  ['en', 'EN', 'English'],
  ['fr', 'FR', 'Français'],
  ['ar', 'ع', 'العربية'],
];

export default function LanguageSelect({ language, onLanguage }: {
  language: Language;
  onLanguage: (language: Language) => void;
}) {
  return (
    <div className="lang-switch" role="group" aria-label={getMessages(language).language} dir="ltr">
      {languages.map(([value, short, name]) => (
        <button key={value} type="button" lang={value} title={name} aria-label={name} aria-pressed={language === value} onClick={() => onLanguage(value)}>
          {short}
        </button>
      ))}
    </div>
  );
}
