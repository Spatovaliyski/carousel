const classNames = new Proxy({}, { get: (_target, name) => String(name) });

export default classNames;
