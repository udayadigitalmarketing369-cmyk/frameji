"use client";

import React from "react";
import styles from "./Title.module.css";

export default function Title() {
  return (
    <div className={styles.container}>
      <h1 className={styles.title}>
        Frame your favorite<br />
        memories with Frameji
      </h1>
    </div>
  );
}
