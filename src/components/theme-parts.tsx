import type { ReactNode } from "react";
import type { Resume } from "@/lib/resume";
import { splitName, type Contact, type ContactKind, type ThemeContent } from "@/lib/theme-content";
import type { ColumnTheme } from "@/lib/themes";
import { Rich } from "./resume-blocks";

const ICONS: Record<ContactKind, ReactNode> = {
  place: (
    <>
      <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z" />
      <circle cx="12" cy="9.500" r="2.500" />
    </>
  ),
  phone: (
    <path d="M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z" />
  ),
  email: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  web: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </>
  ),
};

function Icon({ kind }: { kind: ContactKind }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      {ICONS[kind]}
    </svg>
  );
}

function Contacts({ items, icons = false }: { items: Contact[]; icons?: boolean }) {
  return (
    <ul className="contacts" data-edit="contact">
      {items.map(({ kind, text, index }, i) => (
        <li key={i}>
          {icons && (
            <i>
              <Icon kind={kind} />
            </i>
          )}
          <span data-inline-block={`contact/${index}`} data-inline-label="ช่องทางติดต่อ">
            <Rich text={text} />
          </span>
        </li>
      ))}
    </ul>
  );
}

const Heading = ({ children, block }: { children: ReactNode; block?: string }) => (
  <h2 className="page-first">
    <span data-edit={block}>{children}</span>
  </h2>
);

function Name({ resume }: { resume: Resume }) {
  const [first, last] = splitName(resume.name);
  return (
    <div className="name">
      <h1 data-edit="name" data-placeholder={!resume.name ? "ชื่อและนามสกุล" : undefined}>
        {first && <span className="first">{first} </span>}
        <span className="last">{last}</span>
      </h1>
      <p data-edit="headline" data-placeholder={!resume.title ? "ตำแหน่งที่สมัคร" : undefined}>{resume.title}</p>
    </div>
  );
}

/** What each theme puts above the columns, and first in each of them. */
export function themeParts(theme: ColumnTheme, { resume, contact, summary }: ThemeContent) {
  const labels = resume.lang === "th" ? ["ติดต่อ", "รูป"] : ["Contact", "Photo"];
  const name = <Name resume={resume} />;
  const photo = <div className="photo" role="img" aria-label={labels[1]} data-label={labels[1]} />;
  const about = summary && (
    <p className="about" data-edit={`${summary.id}/text`}>
      <Rich text={summary.text} />
    </p>
  );
  const aboutSection = summary && (
    <>
      <Heading block={summary.id}>{summary.heading}</Heading>
      {about}
    </>
  );
  const contactSection = (icons: boolean) => (
    <>
      <Heading>{labels[0]}</Heading>
      <Contacts items={contact} icons={icons} />
    </>
  );

  if (resume.layout?.photoPosition) {
    return {
      top: <div className={`profile-band position-${resume.layout.photoPosition}`}>{photo}<div>{name}<Contacts items={contact} /></div></div>,
      side: null,
      main: aboutSection,
    };
  }
  switch (theme) {
    case "timeline":
      return {
        top: (
          <>
            {name}
            {photo}
          </>
        ),
        side: contactSection(true),
        main: aboutSection,
      };
    case "classic":
      return {
        top: null,
        side: (
          <>
            {photo}
            {contactSection(true)}
          </>
        ),
        main: (
          <>
            {name}
            {about}
          </>
        ),
      };
    case "block":
      return {
        top: (
          <>
            <div className="card">{about}</div>
            {photo}
            {name}
          </>
        ),
        side: contactSection(false),
        main: null,
      };
    case "capsule": {
      const place = contact.find(({ kind }) => kind === "place");
      return {
        top: (
          <>
            <div>
              <div className="capsule">
                {place && <Icon kind="place" />}
                <p data-edit="contact" data-inline-block={place && `contact/${place.index}`} data-inline-label="ช่องทางติดต่อ">{place && <Rich text={place.text} />}</p>
                {photo}
              </div>
              <Contacts items={contact.filter((item) => item !== place)} />
            </div>
            <div>
              {name}
              {about}
            </div>
          </>
        ),
        side: null,
        main: null,
      };
    }
    case "mono":
      return {
        top: (
          <>
            {name}
            <Contacts items={contact} icons />
          </>
        ),
        side: photo,
        main: aboutSection,
      };
    case "tiles":
      return {
        top: (
          <>
            <div className="tiles">
              <b />
              {photo}
              <b />
            </div>
            <div>
              {name}
              {about}
            </div>
          </>
        ),
        side: <Contacts items={contact} />,
        main: null,
      };
  }
}
