import React from "react";
import Link from "next/link";
import "./Breadcrumb.css";

const bgImage = "/assets/images/JCBL-group-img.jpg";

const Breadcrumb = ({ title, isH1 = false, trimLength }) => {
  const TitleTag = isH1 ? "h1" : "span";
  const words = title ? title.trim().split(/\s+/) : [];
  const linkTitle =
    trimLength && words.length > trimLength
      ? `${words.slice(0, trimLength).join(" ")}...`
      : title;
  return (
    <div
      className="breadcrumb-section"
      style={{
        backgroundImage: `url('${bgImage}')`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    >
      <div className="overlay"></div>

      <div className="container breadcrumb-content">
        <TitleTag className="breadcrumb-title">{title}</TitleTag>

        <div className="breadcrumb-links">
          <Link href="/">Home</Link>
          <span> / </span>
          <span title={title}>{linkTitle}</span>
        </div>
      </div>
    </div>
  );
};

export default Breadcrumb;