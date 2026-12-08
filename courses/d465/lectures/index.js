// D465 lecture collection. Original explanatory scripts written for listening, aligned to the
// course's nine module titles and the concept cards in course.js. Not official WGU or Coursera
// material, and not derived from any assessment.
import m1 from "./m1.js";
import m2 from "./m2.js";
import m3 from "./m3.js";
import m4 from "./m4.js";
import r1r2 from "./r1r2.js";
import r3 from "./r3.js";
import r4r5 from "./r4r5.js";

export default {
  schema: 1,
  courseId: "d465",
  contentVersion: "1.0.0",
  audio: "./audio/manifest.json",
  // Spoken forms for terms speech engines mispronounce (whole-word, case-sensitive).
  pronounce: {
    "SQL": "sequel", "VLOOKUP": "V lookup", "XLOOKUP": "X lookup", "HLOOKUP": "H lookup",
    "SUMIFS": "sum ifs", "SUMIF": "sum if", "COUNTIFS": "count ifs", "COUNTIF": "count if", "AVERAGEIF": "average if",
    "SUMPRODUCT": "sum product", "COUNTA": "count A", "COUNTUNIQUE": "count unique", "IFERROR": "if error",
    "DATEVALUE": "date value", "SUBTOTAL": "subtotal", "CONCATENATE": "concatenate", "CONCAT": "concat",
    "SUBSTR": "substring", "COALESCE": "coalesce", "SAFE_CAST": "safe cast", "SAFE_DIVIDE": "safe divide",
    "NULLIF": "null if", "NULL": "null", "WHERE": "where", "SELECT": "select", "FROM": "from",
    "DESC": "descending", "ASC": "ascending", "LIMIT": "limit", "LIKE": "like", "BETWEEN": "between",
    "HAVING": "having", "DISTINCT": "distinct", "JOIN": "join", "JOINs": "joins", "CTE": "C T E",
    "BigQuery": "Big Query", "GoogleSQL": "Google sequel", "FLOAT64": "float 64", "INT64": "int 64",
    "dplyr": "dee plier", "tidyr": "tidy R", "readr": "read R", "readxl": "read X L", "ggplot2": "gee gee plot 2",
    "ggplot": "gee gee plot", "ggsave": "gee gee save", "aes": "A E S", "geom": "jee-om", "geoms": "jee-oms",
    "RStudio": "R Studio", "CRAN": "cran", "YAML": "yammel", "skimr": "skimmer", "lubridate": "lubri-date",
    "tibble": "tibble", "tibbles": "tibbles", "na.rm": "N A dot R M", "NA": "N A", "NAs": "N As",
    "Rmd": "R M D", ".Rmd": "dot R M D", "ipynb": "I P Y N B", "IDE": "I D E", "CSV": "C S V",
    "TRUE": "true", "FALSE": "false", "facet_wrap": "facet wrap", "n_distinct": "N distinct"
  },
  lectures: [...m1, ...m2, ...m3, ...m4, ...r1r2, ...r3, ...r4r5]
};
