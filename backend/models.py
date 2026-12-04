from datetime import datetime
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


class User(db.Model):
    __tablename__ = 'user'

    user_id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False)
    password = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(50), nullable=False)


class StudentProfile(db.Model):
    __tablename__ = 'student_profile'

    student_id = db.Column(
        db.Integer,
        db.ForeignKey('user.user_id'),
        primary_key=True
    )

    fullName = db.Column(db.String(255))
    city = db.Column(db.String(100))
    area = db.Column(db.String(100), nullable=True)
    major = db.Column(db.String(255))

    cv = db.relationship('CV', backref='student', uselist=False)
    matches = db.relationship('Match', backref='student', lazy=True)


class CompanyProfile(db.Model):
    __tablename__ = 'company_profile'

    company_id = db.Column(
        db.Integer,
        db.ForeignKey('user.user_id'),
        primary_key=True
    )

    company_name = db.Column(db.String(255))
    description = db.Column(db.Text, nullable=True)
    city = db.Column(db.String(100))
    area = db.Column(db.String(100), nullable=True)
    is_vetted = db.Column(db.Boolean, default=False)
    is_blacklisted = db.Column(db.Boolean, default=False)

    internships = db.relationship(
        'Internship',
        backref='company',
        lazy=True
    )


class CV(db.Model):
    __tablename__ = 'cv'

    CV_id = db.Column(db.Integer, primary_key=True)

    student_id = db.Column(
        db.Integer,
        db.ForeignKey('student_profile.student_id')
    )

    skills = db.Column(db.Text)
    education_extracted = db.Column(db.Text)
    experience = db.Column(db.Text)


class Internship(db.Model):
    __tablename__ = 'internship'

    internship_id = db.Column(db.Integer, primary_key=True)

    company_id = db.Column(
        db.Integer,
        db.ForeignKey('company_profile.company_id')
    )

    title = db.Column(db.String(255), nullable=False)
    city = db.Column(db.String(100))
    area = db.Column(db.String(100), nullable=True)
    duration_months = db.Column(db.Integer)
    work_mode = db.Column(db.String(50))
    status = db.Column(db.String(50), default='open')
    required_skills = db.Column(db.Text)

    matches = db.relationship(
        'Match',
        backref='internship',
        lazy=True
    )


class Match(db.Model):
    __tablename__ = 'match'

    match_id = db.Column(db.Integer, primary_key=True)

    student_id = db.Column(
        db.Integer,
        db.ForeignKey('student_profile.student_id')
    )

    internship_id = db.Column(
        db.Integer,
        db.ForeignKey('internship.internship_id')
    )

    match_score = db.Column(db.Numeric(5, 2))
    status = db.Column(db.String(50), default='pending')


class Notification(db.Model):
    __tablename__ = 'notification'

    notification_id = db.Column(db.Integer, primary_key=True)

    user_id = db.Column(
        db.Integer,
        db.ForeignKey('user.user_id'),
        nullable=False
    )

    recipient_id = db.Column(
        db.Integer,
        db.ForeignKey('user.user_id'),
        nullable=False
    )

    title = db.Column(db.String(255), nullable=False)

    message = db.Column(db.String(500), nullable=False)
    notification_type = db.Column(db.String(50), nullable=False)

    match_id = db.Column(
        db.Integer,
        db.ForeignKey('match.match_id'),
        nullable=True
    )

    is_read = db.Column(db.Boolean, default=False, nullable=False)

    created_at = db.Column(
        db.DateTime,
        default=datetime.utcnow,
        nullable=False
    )
