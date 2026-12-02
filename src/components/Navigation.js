import React from "react";
import '../App.css';
import { NAVIGATION_CATEGORIES } from '../data/navigationCategories';

function Navigation({ onClick }) {
    

    return (
        <div className="navigation-page">
            <h1>Highlights</h1>
            <span>pick a category:</span>
            <div className="cards-container" style={{ marginBottom: "5rem" }}>
                {NAVIGATION_CATEGORIES.map(item => (
                    <div
                        key={item.id}
                        className="card"
                        role="button"
                        tabIndex={0}
                        onClick={() => onClick(item.page_name)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(item.page_name); }
                        }}
                    >
                        <img src={item.image_url} alt={item.image_alt} className="icon" />
                        <h3>{item.page_name.toUpperCase()}</h3>
                    </div>

                ))}
            </div>
        </div>
    );
}

export default Navigation;
