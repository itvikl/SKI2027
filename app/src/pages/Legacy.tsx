// Screens that have not been migrated yet. They keep working on the existing site.
export default function Legacy({title, href}: {title: string; href: string}) {
  return (
    <section className="wrap">
      <h2>{title}</h2>
      <p className="lead">המסך הזה עדיין לא הועבר לגרסה החדשה.</p>
      <a className="me-btn" href={href}>
        לפתוח את הגרסה הקיימת
      </a>
    </section>
  )
}
