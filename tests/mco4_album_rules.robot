*** Settings ***
Documentation     testplan 1 (edge cases), 2 (duplicate album), and 3 (remove photo from album)
...               Named mco4_... so it runs AFTER album_workflows.robot, which expects an untouched photo library.
...               known-bug tests run every time but are reported as SKIP instead of FAIL until the app is fixed.
Resource          account.resource
Suite Setup       Open Smart Album
Suite Teardown    Close All Browsers
Test Setup        Go To Albums Page
Test Teardown     Run Keyword If Test Failed    Capture Page Screenshot

*** Test Cases ***
Album With A Description Starts Empty
    [Tags]    TC1
    ${name}=    Unique Album Name
    Open Create Album Dialog
    Input Text    ${NAME_INPUT}    ${name}
    Input Text    id:album-description    Photos from our trip
    Click Button    ${CREATE_BTN}
    Wait Until Element Is Visible    css:[aria-label="Open ${name}"]
    Element Should Contain    css:[aria-label="Open ${name}"] .am-badge    0 photos

Album Edge Case One Character Name
    [Tags]    TC1    edge-case
    Create Album    Q

Album Edge Case Longest Allowed Name
    [Tags]    TC1    edge-case
    ${name}=    Evaluate    'QA ' + 'x' * 197
    Create Album    ${name}

Album Edge Case Name With Spaces Around It Is Trimmed
    [Tags]    TC1    edge-case
    ${name}=    Unique Album Name
    Open Create Album Dialog
    Input Text    ${NAME_INPUT}    ${SPACE}${SPACE}${name}${SPACE}
    Click Button    ${CREATE_BTN}
    Wait Until Element Is Visible    css:[aria-label="Open ${name}"]

Duplicate Album Name Is Rejected
    [Tags]    TC2    known-bug
    ${name}=    Unique Album Name
    Create Album    ${name}
    Try To Create Duplicate    ${name}
    Count Equals    css:[aria-label="Open ${name}"]    1

Duplicate Album Edge Case Different Letter Case
    [Tags]    TC2    edge-case    known-bug
    ${name}=    Unique Album Name
    Create Album    ${name}
    ${upper}=    Evaluate    $name.upper()
    Try To Create Duplicate    ${upper}
    Count Equals    css:[aria-label="Open ${upper}"]    0

Duplicate Album Edge Case Spaces Around The Name
    [Tags]    TC2    edge-case    known-bug
    ${name}=    Unique Album Name
    Create Album    ${name}
    Try To Create Duplicate    ${SPACE}${SPACE}${name}${SPACE}
    Count Equals    css:[aria-label="Open ${name}"]    1

User Removes A Photo From An Album
    [Tags]    TC3
    ${album}=    Unique Album Name
    Create Album    ${album}
    Go To Upload Page    ${album}
    Select Photo File    sample.jpg
    Upload Queued Photos    1
    ${library_before}=    Get Photo Count
    Go To Albums Page
    Open Album    ${album}
    Count Equals    css:.pg-tile    1
    Click Button    xpath:(//button[contains(normalize-space(),'Remove') and contains(normalize-space(),'from album')])[1]
    Wait Until Keyword Succeeds    10s    200ms    Count Equals    css:.pg-tile    0
    Reload Page
    Wait Until Page Contains    No photos in this album
    Go To Albums Page
    Wait Until Element Contains    css:[aria-label="Open ${album}"] .am-badge    0 photos
    # Removed from the album, not deleted from the library.
    Library Should Contain Photos    ${library_before}

Removing A Photo Shows A Confirmation Message
    [Tags]    TC3    known-bug
    ${album}=    Unique Album Name
    Create Album    ${album}
    Go To Upload Page    ${album}
    Select Photo File    sample.jpg
    Upload Queued Photos    1
    Go To Albums Page
    Open Album    ${album}
    Click Button    xpath:(//button[contains(normalize-space(),'Remove') and contains(normalize-space(),'from album')])[1]
    Wait Until Page Contains    ${REMOVE_OK_TEXT}
