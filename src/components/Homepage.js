import React, { useState, useEffect } from "react";
import "../App.css";
import Navbar from "./Navbar";
import { supabase } from "../lib/supabaseClient.mjs";
import { NAVIGATION_CATEGORIES } from "../data/navigationCategories";

function Homepage({ user, onLogout }) {
    const [keywords, setKeywords] = useState([]);
    const [inputValue, setInputValue] = useState("");
    const [suggestions, setSuggestions] = useState([]);
    const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
    const [isNavigationVisible, setIsNavigationVisible] = useState(false);

    useEffect(() => {
        const fetchKeywords = async () => {
            try {
                const { data, error } = await supabase
                    .from('keywords')
                    .select('keyword, file_link')
                    .order('keyword');

                if (error) throw error;

                setKeywords(data || []);
            } catch (error) {
                console.error("Error fetching keywords:", error);
            }
        };

        fetchKeywords();
    }, []);

    useEffect(() => {
        const handleResize = () => {
            setIsMobile(window.innerWidth <= 768);
        };

        window.addEventListener("resize", handleResize);
        return () => {
            window.removeEventListener("resize", handleResize);
        };
    }, []);

    const handleInputChange = (e) => {
        const value = e.target.value;
        setInputValue(value);

        if (value.length > 0) {
            const filtered = keywords.filter((item) =>
                item.keyword.toLowerCase().includes(value.toLowerCase())
            );
            setSuggestions(filtered);
        } else {
            setSuggestions([]);
        }
    };

    const handleSuggestionClick = (fileLink) => {
        window.open(fileLink, "_blank");
    };

    const toggleNavigation = () => {
        setIsNavigationVisible(!isNavigationVisible);
    };

    const handleNavigationClick = (pageName) => {
        setIsNavigationVisible(false);
        window.dispatchEvent(new CustomEvent("navigateTo", { detail: pageName }));
    };

    return (
        <div className="hero-homepage flex-home">
            <Navbar userEmail={user} onLogoutClick={onLogout} />
            <div className="content">
                <h1>Teacher Portal</h1>
                <img
                    className="logo"
                    src="https://colearn.id/_next/static/media/colearn_logo.ff15334a.svg"
                    alt="colearn-logo"
                />
                <div className="search-container">
                    <input
                        className="search-bar-on-homepage"
                        placeholder="Search here..."
                        aria-label="Search"
                        value={inputValue}
                        onChange={handleInputChange}
                    />
                    <img src="https://media.sessions.colearn.id/assets/other/images/2025-06-26T08:53:34.114Z-Search.png" className="search-icon-on-homepage" alt="" />
                    {suggestions.length > 0 && (
                        <ul className="dropdown">
                            {suggestions.map((item, index) => (
                                <li
                                    key={`${item.keyword}-${index}`}
                                    className="dropdown-item"
                                    onClick={() => handleSuggestionClick(item.file_link)}
                                >
                                    {item.keyword}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
            {isMobile && (
                <div
                    className="plus-button-navigation"
                    role="button"
                    tabIndex={0}
                    aria-label={isNavigationVisible ? "Tutup navigasi" : "Buka navigasi"}
                    onClick={toggleNavigation}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleNavigation(); } }}
                    style={{
                        cursor: "pointer",
                        backgroundImage: isNavigationVisible
                            ? "url('https://media.sessions.colearn.id/assets/other/images/2025-01-06T02:47:41.498Z-x_button.png')"
                            : "url('https://media.sessions.colearn.id/assets/other/images/2025-01-06T02:45:09.741Z-plus_button.png')",
                    }}
                ></div>
            )}
            {isNavigationVisible && (
                <div className="navigation-modal">
                    <div className="overlay" onClick={toggleNavigation}></div>
                    <div className="navigation-content">
                        {NAVIGATION_CATEGORIES.map((item, index) => (
                            <div
                                key={item.id}
                                className={`navigation-item item-${index}`}
                                onClick={() => handleNavigationClick(item.page_name)}
                            >
                                <img src={item.image_url} alt={item.image_alt} />
                                <h3>{item.page_name.toUpperCase()}</h3>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default Homepage;