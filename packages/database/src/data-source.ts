import { createAppDataSource } from "./config.js";

const dataSource = createAppDataSource(process.env);

export default dataSource;
