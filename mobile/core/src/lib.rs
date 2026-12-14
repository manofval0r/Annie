//! Annie's mobile core: everything the app does that is not drawing a screen.

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn greeting_names_core_version_and_person() {
        assert_eq!(greeting("Ada".into()), "Annie core 0.1.0 ready, Ada");
    }

    #[test]
    fn greeting_without_a_name_has_no_trailing_comma() {
        assert_eq!(greeting("  ".into()), "Annie core 0.1.0 ready");
    }
}
